"""Loopback-only administrator app. The launcher never tunnels this listener."""
import hmac
import os
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse, JSONResponse

import sessions

BASE = Path(__file__).resolve().parent
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def authenticate(authorization: str = Header(default="")):
    token = os.getenv("AGRI_ADMIN_TOKEN")
    if not token or not hmac.compare_digest(authorization.encode(), f"Bearer {token}".encode()):
        raise HTTPException(status_code=401, detail="Administrator authentication required.")


@app.get("/")
def home():
    return FileResponse(BASE / "admin.html", headers={"Cache-Control": "no-store"})


@app.get("/dashboard", dependencies=[Depends(authenticate)])
def dashboard():
    return JSONResponse(sessions.snapshot(), headers={"Cache-Control": "no-store"})


@app.get("/history", dependencies=[Depends(authenticate)])
def history():
    return JSONResponse(sessions.history(), headers={"Cache-Control": "no-store"})


@app.delete("/history/{session_id}", dependencies=[Depends(authenticate)])
def delete(session_id: str):
    if not sessions.delete_record(session_id):
        raise HTTPException(status_code=404, detail="Session not found.")
    return {"deleted": True}
