"""In-memory live calls and SQLite storage for explicitly consented calls."""
import copy
import json
import os
import re
import sqlite3
from collections import Counter
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import RLock, Thread
from urllib.error import URLError
from urllib.request import Request, urlopen
from uuid import uuid4

from agriculture import now
import firebase_sync

LOCK = RLock()
ACTIVE = {}
COUNTS = Counter()
TOOLS = {}
BASE = Path(__file__).resolve().parent
DETAILS = ("name", "phone", "village", "district", "occupation")
LANGUAGES = {"te", "hi", "en", "auto"}


@contextmanager
def database():
    path = Path(os.getenv("AGRI_DATABASE", str(BASE / "agri.sqlite3")))
    with closing(sqlite3.connect(path, timeout=5)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS calls (id TEXT PRIMARY KEY, ended TEXT, data TEXT)")
        yield db


def prune(db):
    try:
        days = max(1, min(365, int(os.getenv("AGRI_RETENTION_DAYS", "14"))))
    except ValueError:
        days = 14
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    db.execute("DELETE FROM calls WHERE ended < ?", (cutoff,))


def configure(info, user_agent):
    info = info if isinstance(info, dict) else {}
    consent = info.get("consent") is True
    details = {
        key: info[key].strip()[:80] for key in DETAILS
        if consent and isinstance(info.get(key), str) and info[key].strip()
    }
    lower = user_agent.lower()
    browser = next((name for marker, name in (
        ("edg", "Edge"), ("chrome", "Chrome"), ("firefox", "Firefox"), ("safari", "Safari")
    ) if marker in lower), "Other")
    language = info.get("language")
    selected = language if isinstance(language, str) and language in LANGUAGES else "auto"
    return {
        "id": uuid4().hex[:12], "started": now(), "ended": None,
        "status": "Connecting", "language": selected,
        "language_source": "visitor" if selected != "auto" else None,
        "details": details, "transcripts": [], "tools": [], "categories": [],
        "consent": consent, "browser": browser,
        "device": "Mobile" if any(x in lower for x in ("android", "iphone", "mobile")) else "Desktop",
        "latencies_ms": [],
    }


def open_call(info, user_agent):
    call = configure(info, user_agent)
    with LOCK:
        ACTIVE[call["id"]] = call
        COUNTS["calls"] += 1
    return call


def state(call, value):
    with LOCK:
        call["status"] = value


def record_transcript(call, role, text, finished=False):
    if not text:
        return
    with LOCK:
        if role == "visitor":
            language = "te" if re.search(r"[\u0c00-\u0c7f]", text) else (
                "hi" if re.search(r"[\u0900-\u097f]", text) else
                "en" if re.search(r"[A-Za-z]", text) else None
            )
            if language and (call["language"] == "auto" or language != "en"):
                call["language"] = language
                call["language_source"] = "transcript"
        if not call["consent"]:
            return
        rows = call["transcripts"]
        if rows and rows[-1]["role"] == role and not rows[-1]["finished"] and len(rows[-1]["text"]) < 3000:
            rows[-1]["text"] += text[:1000]
            rows[-1]["finished"] = finished
        elif len(rows) < 400:
            rows.append({"at": now(), "role": role, "text": text[:1000],
                         "finished": finished, "language": call["language"]})


def tool_event(call, name, result=None):
    with LOCK:
        if name not in call["categories"]:
            call["categories"].append(name)
        if result is None:
            call["tools"].append({"name": name, "at": now(), "status": "Requesting"})
            return
        status = result["status"]
        event = {"name": name, "at": now(), "status": status, "source": result.get("source"),
                 "retrieved_at": result.get("retrieved_at"), "data": result}
        call["tools"].append(event)
        TOOLS[name] = {key: value for key, value in event.items() if key != "data"}
        COUNTS[f"tool:{name}"] += 1
        COUNTS[f"result:{status}"] += 1


def _mirror_firebase(method, path, payload=None):
    if os.getenv("AGRI_DATABASE"):
        return
    url = firebase_sync._endpoint(path)
    def _send():
        try:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
            headers = {"Content-Type": "application/json", **firebase_sync.auth_headers()}
            req = Request(url, data=body, method=method, headers=headers)
            with urlopen(req, timeout=4):
                pass
        except (URLError, OSError, ValueError):
            pass
    Thread(target=_send, daemon=True).start()


def close_call(call, error=False):
    with LOCK:
        ACTIVE.pop(call["id"], None)
        call["ended"] = now()
        call["status"] = "Failed" if error else "Ended"
        duration = (datetime.fromisoformat(call["ended"]) - datetime.fromisoformat(call["started"])).total_seconds()
        call["duration"] = duration
        COUNTS["completed"] += 1
        COUNTS["seconds"] += duration
        COUNTS["failed"] += int(error)
        COUNTS[f"language:{call['language']}"] += 1
    if call["consent"]:
        with database() as db:
            prune(db)
            db.execute("INSERT INTO calls VALUES (?, ?, ?)", (call["id"], call["ended"], json.dumps(call, ensure_ascii=False)))
        _mirror_firebase("PUT", f"callHistory/{call['id']}", call)


def snapshot():
    with LOCK:
        data = {"active": list(ACTIVE.values()), "counts": dict(COUNTS), "sources": TOOLS}
        return copy.deepcopy(data)


def history():
    with database() as db:
        prune(db)
        rows = [json.loads(row[0]) for row in db.execute("SELECT data FROM calls ORDER BY ended DESC LIMIT 500")]
        if not rows and not os.getenv("AGRI_DATABASE"):
            try:
                req = Request(firebase_sync._endpoint("callHistory"), headers=firebase_sync.auth_headers())
                with urlopen(req, timeout=3) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                if isinstance(raw, dict):
                    loaded = [v for v in raw.values() if isinstance(v, dict) and v.get("id") and v.get("ended")]
                    loaded.sort(key=lambda item: item.get("ended", ""), reverse=True)
                    for item in loaded[:200]:
                        db.execute("INSERT OR IGNORE INTO calls VALUES (?, ?, ?)", (item["id"], item["ended"], json.dumps(item, ensure_ascii=False)))
                    rows = loaded[:500]
            except (URLError, OSError, ValueError):
                pass
        return rows


def delete_record(session_id):
    with database() as db:
        deleted = db.execute("DELETE FROM calls WHERE id = ?", (session_id,)).rowcount > 0
    _mirror_firebase("DELETE", f"callHistory/{session_id}")
    return deleted
