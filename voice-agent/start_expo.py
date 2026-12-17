import argparse
import os
import queue
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

import qrcode
import uvicorn
from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent


def wait_for_page(url, alive, seconds=15, title=b"Farmer Assist AI"):
    deadline = time.monotonic() + seconds
    detail = "Unexpected page content"
    while alive() and time.monotonic() < deadline:
        try:
            with urlopen(url, timeout=3) as response:
                if b"<title>" + title + b"</title>" in response.read():
                    return
        except (URLError, OSError) as error:
            detail = str(error)
        time.sleep(0.5)
    raise RuntimeError(f"The calling page did not become reachable at {url}. {detail}")


def tunnel_url(process):
    lines = queue.Queue()
    registered = threading.Event()

    def read_output():
        for line in process.stdout:
            if " ERR " in line:
                print(line.strip(), file=sys.stderr, flush=True)
            if not registered.is_set():
                lines.put(line)
        if not registered.is_set():
            lines.put(None)

    threading.Thread(target=read_output, daemon=True).start()
    deadline = time.monotonic() + 30
    recent = []
    url = None
    while time.monotonic() < deadline:
        try:
            line = lines.get(timeout=0.25)
        except queue.Empty:
            continue
        if line is None:
            break
        recent = (recent + [line.strip()])[-4:]
        match = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
        if match:
            url = match.group()
        if url and "Registered tunnel connection" in line:
            registered.set()
            return url
    raise RuntimeError("Cloudflare did not create a public URL. " + " | ".join(recent))


def stop_tunnel(tunnel):
    if tunnel.poll() is None:
        tunnel.terminate()
        try:
            tunnel.wait(timeout=5)
        except subprocess.TimeoutExpired:
            tunnel.kill()
            tunnel.wait()


def start_tunnel(cloudflared, local_url):
    for attempt in range(3):
        process = subprocess.Popen(
            [cloudflared, "tunnel", "--protocol", "http2", "--no-autoupdate", "--url", local_url],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
            encoding="utf-8", errors="replace",
            env={key: value for key, value in os.environ.items()
                 if key not in {"GEMINI_API_KEY", "DATA_GOV_API_KEY", "AGRI_ADMIN_TOKEN"}},
        )
        try:
            return process, tunnel_url(process)
        except (RuntimeError, KeyboardInterrupt) as error:
            stop_tunnel(process)
            if attempt == 2 or isinstance(error, KeyboardInterrupt):
                raise
            print(f"Cloudflare attempt {attempt + 1} failed. Retrying...", flush=True)
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--local", action="store_true", help="Run the local calling page only.")
    parser.add_argument("--no-browser", action="store_true", help="Print the local dashboard link without opening it.")
    options = parser.parse_args()
    load_dotenv(BASE / ".env")
    if not os.getenv("GEMINI_API_KEY"):
        if not options.local:
            raise RuntimeError("Set GEMINI_API_KEY to your Google AI Studio key before starting.")
        print("Warning: GEMINI_API_KEY is not set in .env. Local UI will start; live calls require GEMINI_API_KEY.", flush=True)
    for name, default, minimum, maximum in (
        ("AGRI_MAX_CALLS", 3, 1, 20), ("AGRI_CALL_SECONDS", 1800, 10, 1800),
    ):
        value = os.getenv(name, str(default))
        if not value.isdecimal() or not minimum <= int(value) <= maximum:
            raise RuntimeError(f"{name} must be an integer between {minimum} and {maximum}.")
    token = os.getenv("AGRI_ADMIN_TOKEN") or secrets.token_urlsafe(32)
    if len(token) < 24 or not re.fullmatch(r"[A-Za-z0-9_-]+", token):
        raise RuntimeError("AGRI_ADMIN_TOKEN must contain at least 24 letters, digits, hyphens or underscores.")
    os.environ["AGRI_ADMIN_TOKEN"] = token

    cloudflared = shutil.which("cloudflared")
    if not options.local and not cloudflared:
        raise RuntimeError("cloudflared is required for HTTPS. Add it to PATH and start again.")

    qr_path = BASE / "expo-qr.png"
    tunnel = None
    preferred_port = int(os.getenv("AGRI_PORT", "8001")) if options.local else int(os.getenv("AGRI_PORT", "0"))
    try:
        listener = socket.create_server(("127.0.0.1", preferred_port))
    except OSError:
        listener = socket.create_server(("127.0.0.1", 0))
    with listener, socket.create_server(("127.0.0.1", 0)) as admin_listener:
        local_url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        admin_url = f"http://127.0.0.1:{admin_listener.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(
            "mobile_agent:app", ws_max_size=4096, ws_max_queue=8, timeout_graceful_shutdown=3
        ))
        backend = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        admin_server = uvicorn.Server(uvicorn.Config("admin:app", access_log=False, timeout_graceful_shutdown=3))
        dashboard = threading.Thread(target=admin_server.run, kwargs={"sockets": [admin_listener]}, daemon=True)
        backend.start()
        dashboard.start()

        try:
            wait_for_page(local_url, backend.is_alive)
            wait_for_page(admin_url, dashboard.is_alive, title=b"Farmer Assist AI Operations")
            dashboard_link = f"{admin_url}/#token={token}"
            print(f"Local calling page  {local_url}", flush=True)
            print(f"Private dashboard  {dashboard_link}", flush=True)
            if not options.no_browser:
                webbrowser.open(dashboard_link)
            if not options.local:
                qr_path.unlink(missing_ok=True)
                try:
                    tunnel, public_url = start_tunnel(cloudflared, local_url)
                except RuntimeError as error:
                    print(f"{error} Local calling is available. Restart to retry the public tunnel.", flush=True)
                if tunnel:
                    qrcode.make(public_url).save(qr_path)
                    print(f"Public calling page  {public_url}\nQR image  {qr_path}", flush=True)
                    try:
                        wait_for_page(public_url, lambda: backend.is_alive() and tunnel.poll() is None, seconds=28)
                    except RuntimeError as error:
                        print(f"{error} The tunnel is registered. Try opening the QR on mobile data.", flush=True)
            print("Keep this window open during calls. Press Ctrl+C to stop.", flush=True)
            while backend.is_alive() and dashboard.is_alive():
                if tunnel and tunnel.poll() is not None:
                    raise RuntimeError("The public tunnel stopped. Restart to get a new URL and QR code.")
                backend.join(timeout=0.5)
            raise RuntimeError("The backend stopped.")
        finally:
            if tunnel:
                stop_tunnel(tunnel)
            server.should_exit = True
            admin_server.should_exit = True
            backend.join(timeout=5)
            dashboard.join(timeout=5)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (RuntimeError, OSError) as error:
        sys.exit(str(error))
