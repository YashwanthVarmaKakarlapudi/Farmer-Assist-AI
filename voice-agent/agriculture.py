"""Agricultural data adapters shared by voice gateways."""
import asyncio
import os
import re
import time
import unicodedata
from collections import OrderedDict
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from zoneinfo import ZoneInfo

import httpx

import firebase_sync

WEATHER = "https://api.open-meteo.com/v1/forecast"
GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
SOILGRIDS_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"
MANDI = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
MARKET_SOURCE = "https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070"
MARKET_MIRROR = "https://api.dharun.dev/v1/mandi"
MIRROR_DOCS = "https://api.dharun.dev/docs/mandi"
MARKET_RESOURCE = "https://www.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
IMD = "https://mausam.imd.gov.in/responsive/agromet_adv_ser_state_current.php"
SOURCES = {
    "pm-kisan": ("PM-KISAN", "https://pmkisan.gov.in/RegistrationFormupdated.aspx",
                "Use New Farmer Registration. The portal handles identity verification and registration. Never share Aadhaar details with this AI."),
    "crop insurance": ("Pradhan Mantri Fasal Bima Yojana", "https://pmfby.gov.in/",
                       "Check the notified crop, district and season on the official portal. It provides farmer enrolment and application services."),
    "subsidy": ("myScheme, Government of India", "https://www.myscheme.gov.in/",
                "Filter schemes by state and eligibility on the official portal."),
    "andhra pradesh": ("AP Department of Agriculture", "https://agri.ap.gov.in/",
                       "Check the department for state programmes and local extension contacts."),
    "crop advisory": ("ICAR", "https://icar.gov.in/",
                      "For crop and soil-specific advice, consult an ICAR Krishi Vigyan Kendra or local agricultural officer."),
    "pest": ("Directorate of Plant Protection, Quarantine & Storage", "https://ppqs.gov.in/",
             "Use the official plant protection and registration information. Confirm diagnosis and approved crop use with an extension officer."),
    "warnings": ("India Meteorological Department", "https://mausam.imd.gov.in/index_en.php",
                 "Use the Districtwise Warnings and Districtwise Nowcast sections for current alerts."),
    "agromet": ("India Meteorological Department", IMD,
                "Choose the current district bulletin for location-specific agrometeorological advice."),
    "msp": ("Commission for Agricultural Costs and Prices", "https://cacp.da.gov.in/",
            "Consult the official price policy for the commodity and marketing season."),
    "credit": ("Department of Financial Services", "https://financialservices.gov.in/",
               "Consult the official Kisan Credit Card information and confirm current terms with the issuing bank."),
}
CACHE = OrderedDict()
MAX_CACHE = 128
_AP_MANDI_CACHE = {"ts": 0.0, "records": []}
INDIA = ZoneInfo("Asia/Kolkata")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def failure(message, source=None):
    return {"status": "unavailable", "message": message, "source": source}


async def fetch(url, params, ttl=300):
    key = (url, tuple(sorted(params.items())))
    cached = CACHE.get(key)
    if cached and time.monotonic() - cached[0] < ttl:
        CACHE.move_to_end(key)
        return cached[1:]
    async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
        for attempt in range(2):
            try:
                response = await client.get(url, params=params)
                if response.status_code not in (502, 503, 504) or attempt:
                    response.raise_for_status()
                    break
            except (httpx.ConnectError, httpx.TimeoutException):
                if attempt:
                    raise
            await asyncio.sleep(0.2)
        value = (response.json(), now())
    CACHE[key] = (time.monotonic(), *value)
    CACHE.move_to_end(key)
    while len(CACHE) > MAX_CACHE:
        CACHE.popitem(last=False)
    return value


async def weather(place, district="", state="", day=""):
    if not place:
        return failure("Ask the caller for a village, town or district.")
    data, _ = await fetch(GEOCODE, {"name": place, "count": 15, "countryCode": "IN", "language": "en"}, 86400)
    matches = data.get("results", [])
    def normalize(value):
        return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", value.casefold()))

    def contains(result, context, keys):
        hint = normalize(context)
        return not hint or any(hint in normalize(result.get(key, "")) for key in keys)

    matches = [
        item for item in matches
        if contains(item, district, ("admin2", "admin3", "name"))
        and contains(item, state, ("admin1",))
    ]
    if len(matches) != 1:
        return {
            "status": "clarify",
            "message": "Confirm a uniquely matched location. If missing, ask for a nearby town.",
            "matches": [
                ", ".join(part for part in (item.get("name"), item.get("admin2"), item.get("admin1")) if part)
                for item in matches[:5]
            ],
        }

    item = matches[0]
    params = {
        "latitude": item["latitude"], "longitude": item["longitude"], "timezone": "Asia/Kolkata",
        "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
        "hourly": "precipitation_probability,wind_speed_10m",
        "forecast_days": 7,
    }
    forecast, checked = await fetch(WEATHER, params)
    daily = forecast["daily"]
    date_in_india = datetime.now(INDIA).date()
    selected = day or date_in_india.isoformat()
    if selected not in daily["time"]:
        return {"status": "unavailable", "source": WEATHER, "message": "Date is outside the seven-day forecast."}
    hourly = forecast["hourly"]
    index = daily["time"].index(selected)
    return {
        "status": "ok", "source": "https://open-meteo.com/en/docs", "retrieved_at": checked,
        "location": ", ".join(part for part in (item["name"], item.get("admin2"), item.get("admin1")) if part),
        "timezone": "Asia/Kolkata", "official_warnings_portal": SOURCES["warnings"][1],
        "current": forecast["current"], "current_units": forecast["current_units"],
        "daily": {key: values[index] for key, values in daily.items()},
        "daily_units": forecast["daily_units"],
        "hourly_units": forecast["hourly_units"],
        "hourly": [
            [stamp[-5:], rain, wind] for stamp, rain, wind in zip(
                hourly["time"], hourly["precipitation_probability"], hourly["wind_speed_10m"]
            ) if stamp.startswith(selected)
        ],
    }


def _match_gov_mandi_for_crop(crop_name, district_name, gov_records):
    target_key = firebase_sync.normalize_crop_key(crop_name)
    if not target_key or not gov_records:
        return None
    matches = []
    for row in gov_records:
        row_key = firebase_sync.normalize_crop_key(row.get("commodity"))
        if row_key == target_key:
            matches.append(row)
    if not matches:
        return None
    d_norm = str(district_name or "").strip().casefold()
    dist_matches = [
        r for r in matches
        if d_norm and (d_norm in str(r.get("district", "")).casefold() or str(r.get("district", "")).casefold() in d_norm)
    ]
    best = max(matches, key=lambda r: float(r.get("modal_price") or 0))
    local = dist_matches[0] if dist_matches else matches[0]
    return {
        "localYard": f"{local['market']} APMC",
        "localPrice": round(float(local["modal_price"])),
        "bestYard": f"{best['market']} APMC",
        "bestPrice": round(float(best["modal_price"])),
        "priceSource": "District APMC" if dist_matches else "AP State APMC",
        "arrivalCount": len(matches),
        "reportDate": best.get("report_date"),
    }


async def _fetch_ap_gov_records(commodity="", timeout=3.2):
    api_key = os.getenv("DATA_GOV_API_KEY", "").strip()
    if not api_key:
        return []
    now_mono = time.monotonic()
    if not commodity and _AP_MANDI_CACHE["records"] and now_mono - _AP_MANDI_CACHE["ts"] < 600:
        return list(_AP_MANDI_CACHE["records"])
    params = {
        "api-key": api_key,
        "format": "json",
        "limit": 250,
        "filters[state.keyword]": "Andhra Pradesh",
    }
    if commodity:
        params["filters[commodity]"] = commodity
    try:
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            res = await client.get(MANDI, params=params)
            res.raise_for_status()
            data = res.json()
        ap_rows = [
            row for row in (data.get("records", []) or [])
            if "andhra" in str(row.get("state") or "Andhra Pradesh").casefold()
        ]
        parsed = market_records(ap_rows, "")
        if not commodity and parsed:
            _AP_MANDI_CACHE["ts"] = now_mono
            _AP_MANDI_CACHE["records"] = parsed
        return parsed
    except (httpx.HTTPError, ValueError, TypeError, TimeoutError, OSError):
        return list(_AP_MANDI_CACHE["records"]) if not commodity else []


async def market(commodity, state="", district="", market="", variety="", day=""):
    api_key = os.getenv("DATA_GOV_API_KEY")
    if not commodity or not (state or district or market):
        return failure("Ask for the commodity and mandi, district or state.", MARKET_SOURCE)
    filters = {key: value for key, value in {
        "commodity": commodity, "state": state, "district": district, "market": market,
    }.items() if value}
    if api_key and not day:
        try:
            data, checked = await fetch(MANDI, {
                "api-key": api_key, "format": "json", "limit": 100,
                **{f"filters[{key}]": value for key, value in filters.items()},
                **({"filters[variety]": variety} if variety else {}),
            })
            official = market_records(data.get("records", []), variety)
            if official:
                return market_result(official, checked, MARKET_SOURCE, "data.gov.in")
            if district:
                ap_data, ap_checked = await fetch(MANDI, {
                    "api-key": api_key, "format": "json", "limit": 100,
                    "filters[commodity]": commodity,
                    "filters[state]": state or "Andhra Pradesh",
                })
                ap_official = market_records(ap_data.get("records", []), variety)
                if ap_official:
                    res = market_result(ap_official, ap_checked, MARKET_SOURCE, "data.gov.in (AP State APMC)")
                    res["price_source"] = "AP State APMC"
                    return res
        except (httpx.HTTPError, ValueError, TypeError):
            pass
    if day:
        requested = datetime.strptime(day, "%Y-%m-%d").date()
        age = (datetime.now(INDIA).date() - requested).days
        if not 0 <= age < 30:
            return failure("The fallback source covers the last 30 days only.", MIRROR_DOCS)
        filters["date"] = day
    data, checked = await fetch(MARKET_MIRROR, {**filters, "limit": 100})
    upstream = data.get("meta", {}).get("source", {})
    if upstream.get("url") != MARKET_RESOURCE:
        return failure("The fallback did not identify the expected AGMARKNET dataset.", MIRROR_DOCS)
    records = market_records(data.get("data", []), variety, date_field="date")
    if day:
        records = [row for row in records if row["report_date"] == day]
    if not records:
        fb_fallback = await _firebase_market_fallback(commodity, district=district)
        if fb_fallback:
            return fb_fallback
        return failure("No valid mandi price report matched these filters on the reported date.", MIRROR_DOCS)
    return market_result(records, checked, MIRROR_DOCS, "India API mirror of AGMARKNET",
                         upstream.get("retrieved"))


async def _firebase_market_fallback(commodity, district=""):
    target_key = firebase_sync.normalize_crop_key(commodity)
    resolved = await firebase_sync.resolve_ap_location(district) if district else None
    candidates = [resolved] if resolved else list(firebase_sync.AP_DISTRICTS_CATALOG.values())
    for dist in candidates:
        for entry in (dist.get("crops") or []):
            if firebase_sync.normalize_crop_key(entry.get("name")) == target_key:
                msp_val = firebase_sync.OFFICIAL_CACP_MSP_2026_27.get(target_key)
                return {
                    "status": "ok",
                    "source": firebase_sync.database_url(),
                    "publisher": "Farmer Assist AI Reference Baseline (0 live arrivals today)",
                    "retrieved_at": now(),
                    "price_source": "Ref / Off-Season",
                    "unit": "INR per quintal (100 kg)",
                    "records": [{
                        "commodity": entry["name"],
                        "market": entry.get("localYard", dist["name"]),
                        "district": dist["name"],
                        "state": "Andhra Pradesh",
                        "modal_price": entry.get("localPrice"),
                        "best_nearby_yard": entry.get("bestYard"),
                        "best_nearby_price": entry.get("bestPrice"),
                        "price_source": "Ref / Off-Season",
                        "report_date": "Ref / Off-Season",
                    }],
                    "msp_2026_27": msp_val,
                    "msp_label": f"CACP 2026-27 Official MSP INR {msp_val}/qtl" if msp_val else "No Govt MSP",
                }
    return None


async def _fetch_soilgrids_profile(lat, lon, district=None):
    dist = district or firebase_sync.AP_DISTRICTS_CATALOG["eluru"]
    meta = dict(dist.get("soilMeta") or {})
    fallback = {
        "soilType": dist.get("soilType", "Red Sandy Loam (Chalka)"),
        "phRange": meta.get("phRange", "6.2 – 7.2"),
        "ph": meta.get("ph", 6.7),
        "sandPct": meta.get("sandPct", 58),
        "clayPct": meta.get("clayPct", 18),
        "siltPct": meta.get("siltPct", 24),
        "soc": meta.get("soc", 6.8),
        "texture": meta.get("texture", "58% Sand / 18% Clay / 24% Silt"),
        "waterRetention": meta.get("waterRetention", "Medium"),
        "agroClimaticZone": meta.get("agroClimaticZone", "Andhra Pradesh NARP Zone"),
        "irrigationSource": meta.get("irrigationSource", "Canals & Borewells"),
        "suitableCrops": list(meta.get("suitableCrops") or []),
        "soilPropsSource": "District Soil Baseline",
    }
    try:
        async with httpx.AsyncClient(timeout=3.0, trust_env=False) as client:
            res = await client.get(
                SOILGRIDS_URL,
                params=[
                    ("lat", round(float(lat), 4)),
                    ("lon", round(float(lon), 4)),
                    ("property", "phh2o"),
                    ("property", "clay"),
                    ("property", "sand"),
                    ("property", "silt"),
                    ("property", "soc"),
                    ("depth", "0-5cm"),
                    ("value", "mean"),
                ],
            )
            res.raise_for_status()
            payload = res.json()
        layers = (payload.get("properties") or {}).get("layers") or []

        def read_div10(prop_name):
            for layer in layers:
                if isinstance(layer, dict) and layer.get("name") == prop_name:
                    depths = layer.get("depths") or []
                    mean_val = (depths[0].get("values") or {}).get("mean") if depths and isinstance(depths[0], dict) else None
                    if isinstance(mean_val, (int, float)) and mean_val > 0:
                        return round(float(mean_val) / 10.0, 1)
            return None

        live_ph = read_div10("phh2o")
        live_clay = read_div10("clay")
        live_sand = read_div10("sand")
        live_silt = read_div10("silt")
        live_soc = read_div10("soc")
        has_live = any(v is not None for v in (live_ph, live_clay, live_sand, live_silt, live_soc))
        sand = live_sand if live_sand is not None else fallback["sandPct"]
        clay = live_clay if live_clay is not None else fallback["clayPct"]
        silt = live_silt if live_silt is not None else fallback["siltPct"]
        return {
            **fallback,
            "ph": live_ph if live_ph is not None else fallback["ph"],
            "sandPct": sand,
            "clayPct": clay,
            "siltPct": silt,
            "soc": live_soc if live_soc is not None else fallback["soc"],
            "texture": f"{sand}% Sand / {clay}% Clay / {silt}% Silt",
            "soilPropsSource": "ISRIC SoilGrids (0-5cm)" if has_live else fallback["soilPropsSource"],
        }
    except (httpx.HTTPError, ValueError, TypeError, KeyError, OSError):
        return fallback


async def regional_market_guide(location, crop=""):
    """Map any AP village/town/district to its official district, major crops, supply/demand, markets & live weather/soil."""
    resolved = await firebase_sync.resolve_ap_location(location)
    if not resolved:
        return {
            "status": "clarify",
            "source": firebase_sync.database_url(),
            "message": "Could not map that place to an Andhra Pradesh district. Ask the farmer for a nearby town or district in AP (such as Eluru, Vijayawada, Guntur, Kurnool, or Tirupati).",
            "sample_districts": [d["name"] for d in list(firebase_sync.AP_DISTRICTS_CATALOG.values())[:10]],
        }

    async def _safe(coro, default_val, limit=3.2):
        try:
            return await asyncio.wait_for(coro, timeout=limit)
        except Exception:
            return default_val

    default_ctx = {
        "districtCrops": {}, "farmers": {},
        "weather": {}, "soil": {}, "marketMeta": {}, "districts": firebase_sync.AP_DISTRICTS_CATALOG,
    }
    default_soil = {"soilType": resolved.get("soilType", "Red Sandy Loam (Chalka)"), **(resolved.get("soilMeta") or {}), "soilPropsSource": "District Soil Baseline"}

    ctx, gov_records, soil_profile = await asyncio.gather(
        _safe(firebase_sync.fetch_dashboard_context(), default_ctx, 3.2),
        _safe(_fetch_ap_gov_records(), [], 3.5),
        _safe(_fetch_soilgrids_profile(resolved["lat"], resolved["lon"], resolved), default_soil, 3.2),
    )
    district_crops_map = (ctx.get("districtCrops") or {}).get(resolved["id"]) or {}
    has_live_mandi = bool(gov_records)
    market_source = "data.gov.in Live APMC" if has_live_mandi else (ctx.get("marketMeta") or {}).get("sourceLabel", "MoA APY District Baseline + Reference Prices")

    # Auto-focus Officer Dashboard map on caller's resolved district
    asyncio.create_task(firebase_sync.set_live_call(
        True,
        f"LIVE CALL: {resolved['query']} -> {resolved['name']} District ({resolved.get('soilType', '')})",
        selected_district=resolved["id"],
    ))

    enriched_crops = []
    for entry in (resolved.get("crops") or []):
        crop_key = entry.get("cropKey") or firebase_sync.normalize_crop_key(entry.get("name"))
        item = firebase_sync.summarize_district_crop(entry, district_crops_map.get(crop_key))
        item["soilFit"] = firebase_sync.get_crop_soil_fit(resolved, crop_key)
        live_match = _match_gov_mandi_for_crop(item["name"], resolved["name"], gov_records) if has_live_mandi else None
        if live_match:
            item.update(live_match)
        else:
            item["priceSource"] = "Ref / Off-Season"
            item["arrivalCount"] = 0
        enriched_crops.append(item)

    soil_matched_recs = [
        {"name": c["name"], "nameTe": c.get("nameTe"), "saturationPct": c["saturationPct"], "demand": c["demand"], "soilFit": c["soilFit"]["label"]}
        for c in sorted(
            enriched_crops,
            key=lambda x: (x["saturationPct"] - (15 if x["soilFit"]["isPrimary"] else 0), x["saturationPct"]),
        )
        if c["soilFit"]["isPrimary"] and c["saturationPct"] <= 95
    ][:3]

    filtered = enriched_crops
    if crop:
        q = crop.strip().casefold()
        q_key = firebase_sync.normalize_crop_key(crop)
        matches = [
            c for c in enriched_crops
            if c.get("cropKey") == q_key or q in str(c.get("name", "")).casefold() or q in str(c.get("nameTe", "")).casefold()
        ]
        if matches:
            filtered = matches

    fb_soil = dict(ctx.get("soil") or {})
    merged_soil = {**fb_soil, **soil_profile, "district": resolved["name"]}

    return {
        "status": "ok",
        "source": firebase_sync.database_url(),
        "retrieved_at": now(),
        "baseline_source": "MoA APY District Baseline",
        "market_source": market_source,
        "matched_via": resolved.get("matchedVia"),
        "district_id": resolved["id"],
        "district_name": resolved["name"],
        "region": resolved["region"],
        "belt": resolved["belt"],
        "soil_type": soil_profile["soilType"],
        "agro_climatic_zone": soil_profile["agroClimaticZone"],
        "soil_properties": soil_profile,
        "soil_matched_recommendations": soil_matched_recs,
        "coordinates": {"lat": resolved["lat"], "lon": resolved["lon"]},
        "unit": "INR per quintal (100 kg)",
        "major_crops": filtered,
        "all_district_crops": enriched_crops,
        "weather": ctx.get("weather") or {},
        "soil": merged_soil,
    }


async def crop_saturation(crop="", location="Eluru"):
    resolved = await firebase_sync.resolve_ap_location(location or "Eluru")
    if not resolved:
        resolved = firebase_sync.AP_DISTRICTS_CATALOG["eluru"]
    ctx = await firebase_sync.fetch_dashboard_context()
    district_crops_map = (ctx.get("districtCrops") or {}).get(resolved["id"]) or {}

    summaries = []
    for entry in (resolved.get("crops") or []):
        ckey = entry.get("cropKey") or firebase_sync.normalize_crop_key(entry.get("name"))
        item = firebase_sync.summarize_district_crop(entry, district_crops_map.get(ckey))
        item["soilFit"] = firebase_sync.get_crop_soil_fit(resolved, ckey)
        summaries.append(item)

    if not summaries:
        return failure("District crop saturation data is currently unavailable.", firebase_sync.database_url())

    sorted_by_risk = sorted(
        summaries,
        key=lambda item: (item["saturationPct"] - (15 if item["soilFit"]["isPrimary"] else 0), item["saturationPct"]),
    )
    safer_crops = [
        {
            "name": item["name"],
            "nameTe": item["nameTe"],
            "saturationPct": item["saturationPct"],
            "riskLevel": item["riskLevel"],
            "soilFit": item["soilFit"]["label"],
        }
        for item in sorted_by_risk[:2]
    ]

    selected = None
    if crop:
        q = crop.strip().casefold()
        q_key = firebase_sync.normalize_crop_key(crop)
        selected = next(
            (item for item in summaries if item.get("cropKey") == q_key or q in str(item.get("name", "")).casefold()),
            None,
        )

    return {
        "status": "ok",
        "source": firebase_sync.database_url(),
        "retrieved_at": now(),
        "baseline_source": "MoA APY District Baseline",
        "district_id": resolved["id"],
        "district_name": resolved["name"],
        "soil_type": resolved.get("soilType"),
        "agro_climatic_zone": (resolved.get("soilMeta") or {}).get("agroClimaticZone"),
        "soil_meta": resolved.get("soilMeta") or {},
        "market_source": (ctx.get("marketMeta") or {}).get("sourceLabel", "MoA APY District Baseline"),
        "selected_crop": selected,
        "all_crops": summaries,
        "recommended_safer_crops": safer_crops,
        "belt": resolved.get("belt"),
    }


async def log_sowing_intent(crop, acres, village="Pothavarappadu"):
    try:
        acres_num = int(round(float(acres)))
    except (ValueError, TypeError):
        return failure("Ask the farmer for the planned number of acres as a positive number.")
    if not 1 <= acres_num <= 500:
        return failure("Planned acres must be between 1 and 500.")

    clean_village = str(village or "").strip() or "Pothavarappadu"
    resolved = await firebase_sync.resolve_ap_location(clean_village)
    if not resolved:
        resolved = firebase_sync.AP_DISTRICTS_CATALOG["eluru"]
    district_id = resolved["id"]

    q_key = firebase_sync.normalize_crop_key(crop)
    q_norm = str(crop or "").strip().casefold()
    entry = next(
        (
            c for c in (resolved.get("crops") or [])
            if (c.get("cropKey") or firebase_sync.normalize_crop_key(c.get("name"))) == q_key
            or q_norm == str(c.get("name", "")).casefold()
            or q_norm == str(c.get("nameTe", "")).casefold()
        ),
        None,
    )
    if not entry:
        supported = ", ".join(c["name"] for c in (resolved.get("crops") or []))
        return failure(f"Crop '{crop}' not found in {resolved['name']} district tracker. Supported crops: {supported}.")

    crop_key = entry.get("cropKey") or firebase_sync.normalize_crop_key(entry.get("name"))
    updated = await firebase_sync.increment_district_crop_voice_acres(
        district_id, crop_key, acres_num, base_api_acres=entry.get("supplyAcres", 0)
    )
    if not isinstance(updated, dict):
        return failure("Could not write pre-sowing intent to Firebase RTDB right now.", firebase_sync.database_url())

    record_key = await firebase_sync.rtdb_post("records", {
        "districtId": district_id,
        "districtName": resolved["name"],
        "village": clean_village,
        "cropKey": crop_key,
        "cropName": entry["name"],
        "acres": acres_num,
        "source": "Voice Call",
        "verified": False,
        "time": firebase_sync.india_time_label(),
        "ts": int(time.time() * 1000),
    })

    summary = firebase_sync.summarize_district_crop(entry, updated)
    await firebase_sync.set_live_call(
        True,
        f"LIVE CALL: Logged {acres_num} ac {summary['name']} ({clean_village}, {resolved['name']}) -> {summary['saturationPct']}%",
        selected_district=district_id,
    )

    return {
        "status": "ok",
        "source": firebase_sync.database_url(),
        "retrieved_at": now(),
        "record_id": record_key,
        "logged": {
            "districtId": district_id,
            "districtName": resolved["name"],
            "village": clean_village,
            "cropKey": crop_key,
            "crop": summary["name"],
            "acres": acres_num,
        },
        "updated_crop_status": summary,
    }


async def soil_advisory(location=""):
    resolved = await firebase_sync.resolve_ap_location(location or "Eluru")
    if not resolved:
        resolved = firebase_sync.AP_DISTRICTS_CATALOG["eluru"]
    soil, weather_node, soil_profile = await asyncio.gather(
        firebase_sync.rtdb_get("soil"),
        firebase_sync.rtdb_get("weather"),
        _fetch_soilgrids_profile(resolved["lat"], resolved["lon"], resolved),
    )
    if not isinstance(soil, dict) and not isinstance(weather_node, dict) and not soil_profile:
        return failure("Live soil moisture and weather advisory are currently unavailable.", firebase_sync.database_url())
    merged_soil = {
        **(soil if isinstance(soil, dict) else {}),
        **soil_profile,
        "district": resolved["name"],
    }
    soil_matched = [
        c["name"] for c in (resolved.get("crops") or [])
        if firebase_sync.get_crop_soil_fit(resolved, c.get("cropKey") or firebase_sync.normalize_crop_key(c.get("name")))["isPrimary"]
    ]
    return {
        "status": "ok",
        "source": firebase_sync.database_url(),
        "retrieved_at": now(),
        "district_id": resolved["id"],
        "district_name": resolved["name"],
        "soil_type": soil_profile["soilType"],
        "agro_climatic_zone": soil_profile["agroClimaticZone"],
        "soil_matched_crops": soil_matched,
        "soil": merged_soil,
        "weather": weather_node if isinstance(weather_node, dict) else {},
    }


async def farmer_profile(farmer_id="", name=""):
    farmers = firebase_sync.as_indexed_dict(await firebase_sync.rtdb_get("farmers"))
    if not farmers:
        return failure("Farmer registry is currently empty or unavailable.", firebase_sync.database_url())

    fid = str(farmer_id or "").strip()
    if fid and fid in farmers:
        return {
            "status": "ok",
            "source": firebase_sync.database_url(),
            "retrieved_at": now(),
            "farmer_id": fid,
            "profile": farmers[fid],
        }

    q = str(name or "").strip().casefold()
    if q:
        for key, prof in farmers.items():
            if isinstance(prof, dict) and q in str(prof.get("name", "")).casefold():
                return {
                    "status": "ok",
                    "source": firebase_sync.database_url(),
                    "retrieved_at": now(),
                    "farmer_id": key,
                    "profile": prof,
                }

    return {
        "status": "unavailable",
        "source": firebase_sync.database_url(),
        "message": "No matching pre-registered farmer profile found. Ask for village and crop directly.",
    }


def market_records(rows, variety, date_field="arrival_date"):
    records = []
    today = datetime.now(INDIA).date()
    for row in rows:
        try:
            arrival = datetime.strptime(
                row[date_field], "%Y-%m-%d" if date_field == "date" else "%d/%m/%Y"
            ).date()
            if variety and str(row.get("variety", "")).casefold() != variety.casefold():
                continue
            prices = {key: float(row[key]) for key in ("min_price", "max_price", "modal_price")}
            if (arrival > today or not all(row.get(key) for key in ("commodity", "market"))
                    or not 0 < prices["min_price"] <= prices["modal_price"] <= prices["max_price"]):
                continue
        except (ValueError, TypeError, KeyError):
            continue
        records.append({
            **{key: row.get(key) for key in ("commodity", "variety", "market", "district", "state")},
            **prices, "report_date": arrival.isoformat(), "days_old": (today - arrival).days,
        })
    records.sort(key=lambda row: row["report_date"], reverse=True)
    return records


def market_result(records, checked, source, publisher, upstream_time=None):
    return {"status": "ok", "source": source, "publisher": publisher, "retrieved_at": checked,
            "upstream_dataset": MARKET_RESOURCE, "upstream_retrieved_at": upstream_time,
            "unit": "INR per quintal (100 kg)", "records": records[:8]}


class OfficialPage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.fragments = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript", "svg"}:
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript", "svg"} and self.hidden:
            self.hidden -= 1

    def handle_data(self, text):
        cleaned = " ".join(text.split())
        if not self.hidden and 12 <= len(cleaned) <= 350:
            self.fragments.append(cleaned)


OFFICIAL_TERMS = {
    "pm-kisan": ("farmer registration", "authentication", "farmerid", "eligibility"),
    "crop insurance": ("farmer corner", "apply for crop insurance", "premium", "farmer registration"),
    "andhra pradesh": ("extension", "schemes", "farmer", "subsidy"),
    "crop advisory": ("advisory", "krishi vigyan", "crop management", "extension"),
    "pest": ("integrated pest management", "registered products", "label", "plant protection"),
    "agromet": ("bulletins", "district forecast", "agromet advisory"),
    "warnings": ("districtwise", "district warning", "nowcast"),
    "msp": ("minimum support price", "price policy"),
    "credit": ("credit card", "agricultural credit"),
    "subsidy": ("government schemes", "eligibility"),
}


async def page_extract(url, terms):
    agent = "FarmerAssistAI"
    url_parts = urlsplit(url)
    robots_url = f"{url_parts.scheme}://{url_parts.netloc}/robots.txt"
    async with httpx.AsyncClient(timeout=3, headers={"User-Agent": agent}) as client:
        rules = await client.get(robots_url)
        if rules.status_code == 200:
            robots = RobotFileParser()
            robots.parse(rules.text.splitlines())
            if not robots.can_fetch(agent, url):
                return []
        elif rules.status_code != 404:
            return []
        page = OfficialPage()
        async with client.stream("GET", url) as response:
            if response.status_code != 200 or "text/html" not in response.headers.get("content-type", ""):
                return []
            payload = bytearray()
            async for chunk in response.aiter_bytes():
                payload.extend(chunk[:500_000 - len(payload)])
                if len(payload) >= 500_000:
                    break
            page.feed(payload.decode(response.encoding or "utf-8", errors="replace"))
    return list(dict.fromkeys(
        fragment for fragment in page.fragments if any(term in fragment.casefold() for term in terms)
    ))[:6]


async def official_reference(topic):
    if topic not in SOURCES:
        return failure("No supported official reference matched.")
    name, url, guidance = SOURCES[topic]
    result = {
        "status": "reference_only", "source": url, "publisher": name, "guidance": guidance,
        "message": "This is an official directory entry. Current terms, advisories and warnings were not retrieved.",
    }
    try:
        excerpts = await page_extract(url, OFFICIAL_TERMS[topic])
    except (httpx.HTTPError, UnicodeError, LookupError):
        excerpts = []
    if excerpts:
        result.update(
            status="official_page", retrieved_at=now(), excerpts=excerpts,
            message="Excerpts from the official page. Use only facts shown here; this does not verify personal eligibility, prices or active warnings.",
        )
    return result


TOOLS = {
    "weather": (weather, "Fetch India weather forecast. Ask for location and clarify ambiguous places. Use English names and ISO date in India time.",
                {"place": "Village or nearby town name", "district": "District", "state": "State", "day": "ISO date YYYY-MM-DD, optional, default today"}, ["place"]),
    "market": (market, "Get recent official mandi price reports. Use English AGMARKNET commodity and place names.",
               {"commodity": "Commodity", "state": "State", "district": "District", "market": "Mandi name",
                "variety": "Variety, if specified", "day": "Optional ISO date in past 30 days"}, ["commodity"]),
    "official_reference": (official_reference,
                           "Get an official scheme, crop, pest, MSP, credit, IMD warnings or agromet reference. Current terms are not retrieved.",
                           {"topic": "One of: " + ", ".join(SOURCES)}, ["topic"]),
    "regional_market_guide": (regional_market_guide,
                              "Look up major crops, soil type, agro-climatic zone, soil properties, soil-matched crop recommendations, supply/demand status, nearby market price, and best market + best price for an AP village, town, or district (e.g. Pothavarappadu, Nuzvid, Eluru, Guntur, Krishna, Kurnool).",
                              {"location": "Village, town, or district in Andhra Pradesh (e.g. Pothavarappadu)", "crop": "Optional specific crop name"}, ["location"]),
    "crop_saturation": (crop_saturation,
                        "Get live district-scoped pre-sowing crop saturation percentages, glut risk (SAFE/WATCH/GLUT RISK), soil-matched top 2 safer crops, soil type, and CACP 2026-27 MSPs from MoA APY District Baseline + Firebase.",
                        {"crop": "Optional crop name (e.g. Tomato, Chilli, Cotton, Paddy, Maize, Oil Palm, Groundnut)", "location": "Optional AP village, town, or district (defaults to Eluru)"}, []),
    "log_sowing_intent": (log_sowing_intent,
                          "Record a farmer's pre-sowing planned crop and acres to that district's live tracker (/districtCrops/{districtId}/{cropKey}) in Firebase RTDB so the Officer Dashboard updates immediately.",
                          {"crop": "Crop name (e.g. Oil Palm, Maize, Paddy, Tomato, Chilli, Cotton, Mango, Groundnut)", "acres": "Planned acres as integer (e.g. 5)", "village": "Village or town name in AP (e.g. Pothavarappadu, Agiripalli, Nuzvid, Kurnool, Guntur)"}, ["crop", "acres"]),
    "soil_advisory": (soil_advisory,
                      "Get district soil type (Red Sandy Loam / Black Cotton / Deltaic Alluvial), live ISRIC SoilGrids pH/texture/organic carbon (with district baseline fallback), Open-Meteo moisture & ET0 irrigation recommendation, spray status, and soil-matched crop advice.",
                      {"location": "Optional AP village, town, or district (e.g. Pothavarappadu, Guntur, Krishna; defaults to Eluru)"}, []),
    "farmer_profile": (farmer_profile,
                       "Look up a pre-registered farmer caller profile and e-Crop / PMFBY eligibility from Farmer Assist AI Firebase RTDB.",
                       {"farmer_id": "4-digit Farmer ID (e.g. 1001, 1002, 1003)", "name": "Optional farmer name"}, []),
}


def declarations():
    return [{
        "name": name, "description": description, "behavior": "BLOCKING",
        "parameters_json_schema": {
            "type": "object", "properties": {
                key: {"type": "string", "description": label} for key, label in fields.items()
            }, "required": required,
        },
    } for name, (_, description, fields, required) in TOOLS.items()]


async def execute(name, args):
    if name not in TOOLS:
        return failure("Unsupported agricultural tool.")
    handler, _, fields, required = TOOLS[name]
    filtered = {
        key: value.strip() for key, value in (args or {}).items()
        if key in fields and isinstance(value, str) and len(value) <= 80 and value.strip()
    }
    if any(key not in filtered for key in required):
        return failure("Ask the caller for the required details.")
    try:
        return await asyncio.wait_for(handler(**filtered), timeout=12)
    except Exception as exc:
        return failure(f"Data lookup failed temporarily ({type(exc).__name__}). Ask the caller to retry or try another detail.",
                       {"weather": WEATHER, "market": MARKET_SOURCE}.get(name))
