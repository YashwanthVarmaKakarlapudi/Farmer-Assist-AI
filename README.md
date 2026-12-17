# Farmer Assist AI (SowSafe) — AP 26-District Crop Supply & Voice Platform

Farmer Assist AI pairs a zero-build **26-District Andhra Pradesh Officer Supply Dashboard** (`dashboard/`) with a **Hands-Free Smartphone Gemini Voice Call Agent** (`voice-agent/`) synchronized in real time via **Firebase Realtime Database**.

---

## Architecture

- **`dashboard/` (Officer Laptop View):**
  - Interactive 26-district Andhra Pradesh SVG risk map across 4 regions (*North Coastal*, *Central & Godavari Delta*, *South Coastal*, *Rayalaseema*).
  - Per-district crop saturation tracking (`/districtCrops/{districtId}/{cropKey}`) comparing verified/MoA APY acres + pre-sowing voice intent against safe district limits (`Safe <80%`, `Watch 80–100%`, `Glut >100%`).
  - Official **CACP 2026–27** Kharif MSP comparisons (`No Govt MSP` for non-MSP horticulture crops).
  - Live **Open-Meteo** weather/spray & soil moisture/ET0 advisor paired with **ISRIC SoilGrids v2.0** (pH, sand/clay/silt texture, organic carbon) and district NARP agro-climatic soil profiles.
  - District-prioritized `data.gov.in` APMC mandi sync (with cached AP reference rates and `Ref / Off-Season` tags when arrivals are absent), e-Crop sandbox sync, and audit log verification.

- **`voice-agent/` (Mobile Smartphone Caller + Operations Console):**
  - Modern smartphone call UI (`index.html`): **Home Screen → Contacts (Farmer Assist AI) → Active In-Call** with Web Audio ringback, full-duplex 16 kHz capture (`mic-worklet.js`), RMS + multi-frame acoustic bleed protection, and Gemini Live (`gemini-3.8-live`) VAD (`START_SENSITIVITY_LOW`).
  - 26-district village/mandal resolver (`firebase_sync.py`) with phonetic + fuzzy matching and Open-Meteo geocoding fallback, plus soil-aware crop, market, and irrigation advisories (`agriculture.py`).
  - Loopback-only **Farmer Assist AI Operations** monitor (`admin.py` / `admin.html`) for live calls, tool outcomes, and consented transcripts (`sessions.py`).

---

## Shared Firebase Realtime Database Schema

Root: `https://agri-ivr-default-rtdb.asia-southeast1.firebasedatabase.app`

- `/districtCrops/{districtId}/{cropKey}` — Per-district `apiAcres`, `voiceAcres`, and synced `markets`
- `/selectedDistrict` — Currently focused AP district ID on the dashboard map
- `/weather` & `/soil` — Live Open-Meteo & district soil properties for the active district
- `/marketMeta` — Active mandi feed source metadata (`Live Gov API` vs `Cached AP Mandi Feed`)
- `/farmers` — Pre-registered e-Crop / PMFBY caller profiles
- `/records` — Field, API, and Voice Call pre-sowing acreage logs
- `/liveCall` — Active voice session status + auto-detected `selectedDistrict`

---

## Setup & Local Run

### 1. Officer Dashboard (`dashboard/`)
Serve the repository root on port `8000`:

```powershell
python -m http.server 8000
```

Open **`http://localhost:8000/dashboard/`**.  
*(Optional: set `localStorage.setItem("sowsafe_data_gov_api_key", "<key>")` in the browser console to enable live `data.gov.in` mandi queries from the dashboard button.)*

### 2. Voice Agent (`voice-agent/`)
1. Create the virtual environment and install runtime dependencies:
   ```powershell
   cd voice-agent
   python -m venv venv
   .\venv\Scripts\python.exe -m pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and add `GEMINI_API_KEY` (and optional `DATA_GOV_API_KEY`).
3. Start the voice server + Cloudflare HTTP/2 mobile tunnel:
   ```powershell
   .\start-expo.bat --no-browser
   ```
   *(Or run locally without tunneling via `.\start-local.bat --no-browser`.)*

---

## Unit Tests

```powershell
.\voice-agent\venv\Scripts\python.exe -B -m unittest -v voice-agent\test_agriculture.py
```

---

## Free Cloud Deployment (Render)

This repository includes [Dockerfile](Dockerfile) and [render.yaml](render.yaml) so all 3 sites run on a single Render Free Web Service:

1. Push the repository to GitHub (`.gitignore` excludes `.env`, `venv/`, and `agri.sqlite3`).
2. In Render, click **New + → Blueprint** (or **New Web Service → Docker**) and select your repo.
3. Enter `GEMINI_API_KEY`, your own chosen `AGRI_ADMIN_TOKEN`, and optional `DATA_GOV_API_KEY` when prompted.
4. Once deployed (`https://<your-service>.onrender.com`):
   - **Smartphone Voice Caller:** `https://<your-service>.onrender.com/`
   - **Officer Supply Dashboard:** `https://<your-service>.onrender.com/dashboard/`
   - **Operations Console:** `https://<your-service>.onrender.com/ops/` *(enter your `AGRI_ADMIN_TOKEN`, or open `/ops/#token=<AGRI_ADMIN_TOKEN>`)*
