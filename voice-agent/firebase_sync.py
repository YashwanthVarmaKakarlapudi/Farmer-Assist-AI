"""Async Firebase Realtime Database REST client & 26-District AP Location Resolver for Farmer Assist AI."""
import asyncio
import difflib
import json
import logging
import math
import os
import re
import threading
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx

DEFAULT_FIREBASE_URL = "https://agri-ivr-default-rtdb.asia-southeast1.firebasedatabase.app"
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
INDIA = ZoneInfo("Asia/Kolkata")
FIREBASE_SCOPES = (
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/firebase.database",
)
_CRED_LOCK = threading.Lock()
_CRED_CACHE = {"raw": None, "creds": None}
_LOGGER = logging.getLogger("uvicorn.error")

OFFICIAL_CACP_MSP_2026_27 = {
    "paddy": 2441,
    "cotton": 8267,
    "black_gram": 8200,
    "groundnut": 7517,
    "maize": 2410,
    "red_gram": 8450,
}


def normalize_crop_key(name):
    s = str(name or "").strip().casefold()
    if not s:
        return ""
    if "paddy" in s or "rice" in s or "వరి" in s or "धान" in s:
        return "paddy"
    if "tomato" in s or "టమాటా" in s or "టమోటా" in s or "टमाटर" in s:
        return "tomato"
    if "chilli" in s or "chili" in s or "మిరప" in s or "मिर्च" in s:
        return "chilli"
    if "cotton" in s or "పత్తి" in s or "कपास" in s:
        return "cotton"
    if "maize" in s or "corn" in s or "మొక్కజొన్న" in s:
        return "maize"
    if "groundnut" in s or "peanut" in s or "వేరుశనగ" in s:
        return "groundnut"
    if "bengal gram" in s or "chana" in s or "శనగ" in s:
        return "bengal_gram"
    if "black gram" in s or "urad" in s or "మినుము" in s:
        return "black_gram"
    if "red gram" in s or "tur" in s or "arhar" in s or "కంది" in s:
        return "red_gram"
    if "oil palm" in s or "ఆయిల్ పామ్" in s:
        return "oil_palm"
    if "mango" in s or "మామిడి" in s:
        return "mango"
    if "sugarcane" in s or "చెరకు" in s:
        return "sugarcane"
    if "onion" in s or "ఉల్లి" in s:
        return "onion"
    if "turmeric" in s or "పసుపు" in s:
        return "turmeric"
    if "banana" in s or "అరటి" in s:
        return "banana"
    if "cashew" in s or "జీడి" in s:
        return "cashew"
    if "coconut" in s or "కొబ్బరి" in s:
        return "coconut"
    if "coffee" in s or "pepper" in s:
        return "coffee_pepper"
    if "millet" in s or "ragi" in s or "రాగులు" in s:
        return "millets"
    if "lemon" in s or "citrus" in s:
        return "lemon"
    if "sesame" in s or "నువ్వులు" in s:
        return "sesame"
    if "sweet orange" in s or "బత్తాయి" in s:
        return "sweet_orange"
    if "tamarind" in s or "చింతపండు" in s:
        return "tamarind"
    if "tobacco" in s or "పొగాకు" in s:
        return "tobacco"
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


AP_DISTRICTS_CATALOG = {
    "srikakulam": {
        "id": "srikakulam", "name": "Srikakulam", "region": "North Coastal",
        "belt": "Srikakulam / Amadalavalasa / Palasa", "lat": 18.30, "lon": 83.90,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 240, "safeLimit": 420, "demand": "BALANCED", "localYard": "Amadalavalasa", "localPrice": 2460, "bestYard": "Srikakulam", "bestPrice": 2540},
            {"name": "Cashew", "nameTe": "జీడిమామిడి", "supplyAcres": 120, "safeLimit": 190, "demand": "HIGH DEMAND", "localYard": "Palasa", "localPrice": 13800, "bestYard": "Palasa", "bestPrice": 14400},
            {"name": "Black Gram (Urad)", "nameTe": "మినుము", "supplyAcres": 85, "safeLimit": 170, "demand": "HIGH DEMAND", "localYard": "Srikakulam", "localPrice": 7900, "bestYard": "Vizianagaram", "bestPrice": 8250},
        ],
    },
    "manyam": {
        "id": "manyam", "name": "Parvathipuram Manyam", "region": "North Coastal",
        "belt": "Parvathipuram / Salur / Palakonda", "lat": 18.78, "lon": 83.43,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 185, "safeLimit": 320, "demand": "BALANCED", "localYard": "Parvathipuram", "localPrice": 2445, "bestYard": "Vizianagaram", "bestPrice": 2520},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 90, "safeLimit": 180, "demand": "HIGH DEMAND", "localYard": "Salur", "localPrice": 2210, "bestYard": "Guntur", "bestPrice": 2380},
            {"cropId": "3", "name": "Cotton", "nameTe": "పత్తి", "supplyAcres": 110, "safeLimit": 190, "demand": "BALANCED", "localYard": "Parvathipuram", "localPrice": 7850, "bestYard": "Guntur", "bestPrice": 8320},
        ],
    },
    "vizianagaram": {
        "id": "vizianagaram", "name": "Vizianagaram", "region": "North Coastal",
        "belt": "Vizianagaram / Bobbili / Cheepurupalli", "lat": 18.12, "lon": 83.40,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 210, "safeLimit": 380, "demand": "BALANCED", "localYard": "Vizianagaram", "localPrice": 2475, "bestYard": "Tenali", "bestPrice": 2560},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 135, "safeLimit": 160, "demand": "BALANCED", "localYard": "Bobbili", "localPrice": 2260, "bestYard": "Vijayawada", "bestPrice": 2390},
            {"name": "Mango", "nameTe": "మామిడి", "supplyAcres": 115, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Vizianagaram", "localPrice": 4100, "bestYard": "Visakhapatnam", "bestPrice": 4700},
        ],
    },
    "visakhapatnam": {
        "id": "visakhapatnam", "name": "Visakhapatnam", "region": "North Coastal",
        "belt": "Visakhapatnam / Bheemunipatnam", "lat": 17.69, "lon": 83.22,
        "crops": [
            {"cropId": "1", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 155, "safeLimit": 180, "demand": "BALANCED", "localYard": "Visakhapatnam", "localPrice": 1920, "bestYard": "Guntur", "bestPrice": 2150},
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 130, "safeLimit": 260, "demand": "HIGH DEMAND", "localYard": "Bheemunipatnam", "localPrice": 2490, "bestYard": "Tenali", "bestPrice": 2560},
            {"name": "Banana", "nameTe": "అరటి", "supplyAcres": 95, "safeLimit": 170, "demand": "HIGH DEMAND", "localYard": "Visakhapatnam", "localPrice": 1750, "bestYard": "Vijayawada", "bestPrice": 2050},
        ],
    },
    "anakapalli": {
        "id": "anakapalli", "name": "Anakapalli", "region": "North Coastal",
        "belt": "Anakapalli / Narsipatnam / Yelamanchili", "lat": 17.69, "lon": 83.00,
        "crops": [
            {"name": "Sugarcane", "nameTe": "చెరకు", "supplyAcres": 195, "safeLimit": 240, "demand": "BALANCED", "localYard": "Anakapalli", "localPrice": 3350, "bestYard": "Anakapalli", "bestPrice": 3520},
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 160, "safeLimit": 310, "demand": "HIGH DEMAND", "localYard": "Narsipatnam", "localPrice": 2465, "bestYard": "Tenali", "bestPrice": 2560},
            {"name": "Sesame", "nameTe": "నువ్వులు", "supplyAcres": 65, "safeLimit": 140, "demand": "HIGH DEMAND", "localYard": "Yelamanchili", "localPrice": 11200, "bestYard": "Guntur", "bestPrice": 11850},
        ],
    },
    "alluri": {
        "id": "alluri", "name": "Alluri Sitharama Raju", "region": "North Coastal",
        "belt": "Paderu / Araku Valley / Chintapalli", "lat": 18.08, "lon": 82.66,
        "crops": [
            {"name": "Millets (Ragi)", "nameTe": "రాగులు", "supplyAcres": 95, "safeLimit": 200, "demand": "HIGH DEMAND", "localYard": "Araku Valley", "localPrice": 2385, "bestYard": "Visakhapatnam", "bestPrice": 2950},
            {"name": "Coffee / Pepper", "nameTe": "కాఫీ / మిరియాలు", "supplyAcres": 130, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Paderu", "localPrice": 22500, "bestYard": "Visakhapatnam", "bestPrice": 24200},
            {"name": "Turmeric", "nameTe": "పసుపు", "supplyAcres": 85, "safeLimit": 160, "demand": "BALANCED", "localYard": "Chintapalli", "localPrice": 12400, "bestYard": "Guntur", "bestPrice": 13400},
        ],
    },
    "kakinada": {
        "id": "kakinada", "name": "Kakinada", "region": "Central & Godavari Delta",
        "belt": "Kakinada / Peddapuram / Tuni", "lat": 16.99, "lon": 82.25,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 230, "safeLimit": 390, "demand": "BALANCED", "localYard": "Kakinada", "localPrice": 2550, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Coconut", "nameTe": "కొబ్బరి", "supplyAcres": 150, "safeLimit": 250, "demand": "HIGH DEMAND", "localYard": "Tuni", "localPrice": 3100, "bestYard": "Vijayawada", "bestPrice": 3450},
            {"name": "Oil Palm", "nameTe": "ఆయిల్ పామ్", "supplyAcres": 110, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Peddapuram", "localPrice": 1340, "bestYard": "Eluru", "bestPrice": 1390},
        ],
    },
    "east_godavari": {
        "id": "east_godavari", "name": "East Godavari", "region": "Central & Godavari Delta",
        "belt": "Rajahmundry / Kovvur / Nidadavole", "lat": 17.00, "lon": 81.78,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 265, "safeLimit": 400, "demand": "BALANCED", "localYard": "Rajahmundry", "localPrice": 2520, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Banana", "nameTe": "అరటి", "supplyAcres": 185, "safeLimit": 210, "demand": "BALANCED", "localYard": "Kovvur", "localPrice": 1820, "bestYard": "Vijayawada", "bestPrice": 2050},
            {"name": "Black Gram (Urad)", "nameTe": "మినుము", "supplyAcres": 90, "safeLimit": 180, "demand": "HIGH DEMAND", "localYard": "Rajahmundry", "localPrice": 7950, "bestYard": "Guntur", "bestPrice": 8250},
        ],
    },
    "konaseema": {
        "id": "konaseema", "name": "Konaseema", "region": "Central & Godavari Delta",
        "belt": "Amalapuram / Ramachandrapuram / Razole", "lat": 16.58, "lon": 82.00,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 280, "safeLimit": 380, "demand": "BALANCED", "localYard": "Ramachandrapuram", "localPrice": 2441, "bestYard": "Kakinada", "bestPrice": 2550},
            {"name": "Coconut", "nameTe": "కొబ్బరి", "supplyAcres": 175, "safeLimit": 240, "demand": "HIGH DEMAND", "localYard": "Amalapuram", "localPrice": 3150, "bestYard": "Hyderabad", "bestPrice": 3550},
            {"name": "Banana", "nameTe": "అరటి", "supplyAcres": 120, "safeLimit": 190, "demand": "HIGH DEMAND", "localYard": "Razole", "localPrice": 1780, "bestYard": "Vijayawada", "bestPrice": 2050},
        ],
    },
    "eluru": {
        "id": "eluru", "name": "Eluru", "region": "Central & Godavari Delta",
        "belt": "Pothavarappadu / Agiripalli / Nuzvid Belt", "lat": 16.71, "lon": 81.10,
        "crops": [
            {"cropKey": "tomato", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 145, "safeLimit": 200, "demand": "BALANCED", "localYard": "Vijayawada", "localPrice": 1850, "bestYard": "Guntur", "bestPrice": 2150},
            {"cropKey": "chilli", "name": "Chilli", "nameTe": "మిరప", "supplyAcres": 70, "safeLimit": 250, "demand": "HIGH DEMAND", "localYard": "Nuzvid", "localPrice": 13550, "bestYard": "Guntur", "bestPrice": 14200},
            {"cropKey": "cotton", "name": "Cotton", "nameTe": "పత్తి", "supplyAcres": 195, "safeLimit": 300, "demand": "BALANCED", "localYard": "Vijayawada", "localPrice": 7950, "bestYard": "Guntur", "bestPrice": 8320},
            {"cropKey": "paddy", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 160, "safeLimit": 400, "demand": "HIGH DEMAND", "localYard": "Nuzvid", "localPrice": 2480, "bestYard": "Tenali", "bestPrice": 2560},
            {"cropKey": "maize", "name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 95, "safeLimit": 200, "demand": "HIGH DEMAND", "localYard": "Jangareddygudem", "localPrice": 2240, "bestYard": "Guntur", "bestPrice": 2380},
            {"cropKey": "oil_palm", "name": "Oil Palm", "nameTe": "ఆయిల్ పామ్", "supplyAcres": 140, "safeLimit": 260, "demand": "HIGH DEMAND", "localYard": "Eluru", "localPrice": 1320, "bestYard": "Pedavegi", "bestPrice": 1390},
            {"cropKey": "mango", "name": "Mango (Banginapalli)", "nameTe": "మామిడి", "supplyAcres": 190, "safeLimit": 310, "demand": "BALANCED", "localYard": "Nuzvid", "localPrice": 4200, "bestYard": "Vijayawada", "bestPrice": 4850},
        ],
    },
    "west_godavari": {
        "id": "west_godavari", "name": "West Godavari", "region": "Central & Godavari Delta",
        "belt": "Bhimavaram / Tadepalligudem / Tanuku", "lat": 16.54, "lon": 81.52,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 310, "safeLimit": 370, "demand": "BALANCED", "localYard": "Tadepalligudem", "localPrice": 2510, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Black Gram (Urad)", "nameTe": "మినుము", "supplyAcres": 85, "safeLimit": 175, "demand": "HIGH DEMAND", "localYard": "Tanuku", "localPrice": 7920, "bestYard": "Guntur", "bestPrice": 8250},
            {"name": "Coconut", "nameTe": "కొబ్బరి", "supplyAcres": 130, "safeLimit": 220, "demand": "HIGH DEMAND", "localYard": "Bhimavaram", "localPrice": 3080, "bestYard": "Vijayawada", "bestPrice": 3450},
        ],
    },
    "ntr": {
        "id": "ntr", "name": "NTR", "region": "Central & Godavari Delta",
        "belt": "Vijayawada / Mylavaram / Nandigama", "lat": 16.51, "lon": 80.65,
        "crops": [
            {"cropId": "1", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 185, "safeLimit": 200, "demand": "GLUT RISK", "localYard": "Vijayawada", "localPrice": 1850, "bestYard": "Guntur", "bestPrice": 2150},
            {"cropId": "3", "name": "Cotton", "nameTe": "పత్తి", "supplyAcres": 230, "safeLimit": 300, "demand": "BALANCED", "localYard": "Vijayawada", "localPrice": 7950, "bestYard": "Guntur", "bestPrice": 8320},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 85, "safeLimit": 190, "demand": "HIGH DEMAND", "localYard": "Vijayawada", "localPrice": 2240, "bestYard": "Guntur", "bestPrice": 2380},
        ],
    },
    "krishna": {
        "id": "krishna", "name": "Krishna", "region": "Central & Godavari Delta",
        "belt": "Machilipatnam / Gudivada / Gannavaram", "lat": 16.19, "lon": 81.14,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 250, "safeLimit": 390, "demand": "BALANCED", "localYard": "Gudivada", "localPrice": 2495, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Black Gram (Urad)", "nameTe": "మినుము", "supplyAcres": 90, "safeLimit": 185, "demand": "HIGH DEMAND", "localYard": "Machilipatnam", "localPrice": 7850, "bestYard": "Guntur", "bestPrice": 8250},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 75, "safeLimit": 180, "demand": "HIGH DEMAND", "localYard": "Gannavaram", "localPrice": 2230, "bestYard": "Guntur", "bestPrice": 2380},
        ],
    },
    "palnadu": {
        "id": "palnadu", "name": "Palnadu", "region": "Central & Godavari Delta",
        "belt": "Narasaraopet / Krosuru / Piduguralla", "lat": 16.24, "lon": 80.05,
        "crops": [
            {"cropId": "3", "name": "Cotton", "nameTe": "పత్తి", "supplyAcres": 245, "safeLimit": 280, "demand": "BALANCED", "localYard": "Krosuru", "localPrice": 8000, "bestYard": "Narasaraopet", "bestPrice": 9000},
            {"cropId": "2", "name": "Chilli", "nameTe": "మిరప", "supplyAcres": 175, "safeLimit": 240, "demand": "HIGH DEMAND", "localYard": "Piduguralla", "localPrice": 13900, "bestYard": "Guntur", "bestPrice": 14650},
            {"name": "Red Gram (Tur)", "nameTe": "కంది", "supplyAcres": 110, "safeLimit": 230, "demand": "HIGH DEMAND", "localYard": "Narasaraopet", "localPrice": 9000, "bestYard": "Guntur", "bestPrice": 9250},
        ],
    },
    "guntur": {
        "id": "guntur", "name": "Guntur", "region": "Central & Godavari Delta",
        "belt": "Guntur / Tenali / Duggirala", "lat": 16.31, "lon": 80.44,
        "crops": [
            {"cropId": "2", "name": "Chilli", "nameTe": "మిరప", "supplyAcres": 130, "safeLimit": 260, "demand": "HIGH DEMAND", "localYard": "Guntur", "localPrice": 14200, "bestYard": "Guntur", "bestPrice": 14650},
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 195, "safeLimit": 360, "demand": "BALANCED", "localYard": "Tenali", "localPrice": 2560, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Turmeric", "nameTe": "పసుపు", "supplyAcres": 95, "safeLimit": 185, "demand": "HIGH DEMAND", "localYard": "Duggirala", "localPrice": 12800, "bestYard": "Guntur", "bestPrice": 13400},
        ],
    },
    "bapatla": {
        "id": "bapatla", "name": "Bapatla", "region": "South Coastal",
        "belt": "Bapatla / Chirala / Repalle", "lat": 15.90, "lon": 80.47,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 235, "safeLimit": 340, "demand": "BALANCED", "localYard": "Repalle", "localPrice": 2500, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 115, "safeLimit": 200, "demand": "HIGH DEMAND", "localYard": "Chirala", "localPrice": 7450, "bestYard": "Guntur", "bestPrice": 7850},
            {"name": "Black Gram (Urad)", "nameTe": "మినుము", "supplyAcres": 80, "safeLimit": 170, "demand": "HIGH DEMAND", "localYard": "Bapatla", "localPrice": 7880, "bestYard": "Guntur", "bestPrice": 8250},
        ],
    },
    "prakasam": {
        "id": "prakasam", "name": "Prakasam", "region": "South Coastal",
        "belt": "Ongole / Darsi / Markapur", "lat": 15.51, "lon": 80.05,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 175, "safeLimit": 340, "demand": "HIGH DEMAND", "localYard": "Darsi", "localPrice": 2600, "bestYard": "Darsi", "bestPrice": 2600},
            {"name": "Bengal Gram (Chana)", "nameTe": "శనగలు", "supplyAcres": 205, "safeLimit": 225, "demand": "GLUT RISK", "localYard": "Ongole", "localPrice": 5850, "bestYard": "Guntur", "bestPrice": 6250},
            {"name": "Tobacco", "nameTe": "పొగాకు", "supplyAcres": 155, "safeLimit": 220, "demand": "BALANCED", "localYard": "Ongole", "localPrice": 24500, "bestYard": "Guntur", "bestPrice": 26100},
        ],
    },
    "nellore": {
        "id": "nellore", "name": "SPSR Nellore", "region": "South Coastal",
        "belt": "Nellore / Kavali / Gudur", "lat": 14.44, "lon": 79.99,
        "crops": [
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 295, "safeLimit": 360, "demand": "BALANCED", "localYard": "Nellore", "localPrice": 2520, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Lemon / Citrus", "nameTe": "నిమ్మ", "supplyAcres": 120, "safeLimit": 190, "demand": "HIGH DEMAND", "localYard": "Gudur", "localPrice": 3800, "bestYard": "Vijayawada", "bestPrice": 4450},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 95, "safeLimit": 185, "demand": "HIGH DEMAND", "localYard": "Kavali", "localPrice": 7400, "bestYard": "Tirupati", "bestPrice": 7750},
        ],
    },
    "tirupati": {
        "id": "tirupati", "name": "Tirupati", "region": "South Coastal",
        "belt": "Tirupati / Srikalahasti / Sullurpeta", "lat": 13.63, "lon": 79.42,
        "crops": [
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 145, "safeLimit": 220, "demand": "BALANCED", "localYard": "Tirupati", "localPrice": 7520, "bestYard": "Adoni", "bestPrice": 7780},
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 165, "safeLimit": 310, "demand": "HIGH DEMAND", "localYard": "Srikalahasti", "localPrice": 2490, "bestYard": "Nellore", "bestPrice": 2540},
            {"name": "Mango", "nameTe": "మామిడి", "supplyAcres": 130, "safeLimit": 240, "demand": "HIGH DEMAND", "localYard": "Tirupati", "localPrice": 4350, "bestYard": "Chittoor", "bestPrice": 4950},
        ],
    },
    "kurnool": {
        "id": "kurnool", "name": "Kurnool", "region": "Rayalaseema",
        "belt": "Kurnool / Adoni / Pattikonda", "lat": 15.83, "lon": 78.04,
        "crops": [
            {"name": "Onion", "nameTe": "ఉల్లి", "supplyAcres": 225, "safeLimit": 210, "demand": "GLUT RISK", "localYard": "Kurnool", "localPrice": 1650, "bestYard": "Vijayawada", "bestPrice": 2150},
            {"cropId": "1", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 185, "safeLimit": 200, "demand": "GLUT RISK", "localYard": "Pattikonda", "localPrice": 1000, "bestYard": "Madanapalle", "bestPrice": 1950},
            {"cropId": "3", "name": "Cotton", "nameTe": "పత్తి", "supplyAcres": 215, "safeLimit": 280, "demand": "BALANCED", "localYard": "Adoni", "localPrice": 8020, "bestYard": "Guntur", "bestPrice": 8320},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 165, "safeLimit": 280, "demand": "HIGH DEMAND", "localYard": "Kurnool", "localPrice": 7450, "bestYard": "Adoni", "bestPrice": 7780},
        ],
    },
    "nandyal": {
        "id": "nandyal", "name": "Nandyal", "region": "Rayalaseema",
        "belt": "Nandyal / Banaganapalle / Allagadda", "lat": 15.48, "lon": 78.48,
        "crops": [
            {"name": "Bengal Gram (Chana)", "nameTe": "శనగలు", "supplyAcres": 190, "safeLimit": 220, "demand": "BALANCED", "localYard": "Nandyal", "localPrice": 5900, "bestYard": "Guntur", "bestPrice": 6250},
            {"cropId": "4", "name": "Paddy", "nameTe": "వరి", "supplyAcres": 180, "safeLimit": 330, "demand": "HIGH DEMAND", "localYard": "Allagadda", "localPrice": 2510, "bestYard": "Tenali", "bestPrice": 2590},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 95, "safeLimit": 185, "demand": "HIGH DEMAND", "localYard": "Nandyal", "localPrice": 2220, "bestYard": "Guntur", "bestPrice": 2380},
        ],
    },
    "anantapur": {
        "id": "anantapur", "name": "Anantapur", "region": "Rayalaseema",
        "belt": "Anantapur / Tadipatri / Gooty", "lat": 14.68, "lon": 77.60,
        "crops": [
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 230, "safeLimit": 260, "demand": "BALANCED", "localYard": "Anantapur", "localPrice": 7420, "bestYard": "Adoni", "bestPrice": 7780},
            {"name": "Banana", "nameTe": "అరటి", "supplyAcres": 145, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Tadipatri", "localPrice": 1890, "bestYard": "Hyderabad", "bestPrice": 2280},
            {"name": "Sweet Orange", "nameTe": "బత్తాయి", "supplyAcres": 110, "safeLimit": 195, "demand": "HIGH DEMAND", "localYard": "Anantapur", "localPrice": 3600, "bestYard": "Vijayawada", "bestPrice": 4200},
        ],
    },
    "kadapa": {
        "id": "kadapa", "name": "YSR Kadapa", "region": "Rayalaseema",
        "belt": "Kadapa / Proddatur / Pulivendula", "lat": 14.47, "lon": 78.82,
        "crops": [
            {"name": "Banana", "nameTe": "అరటి", "supplyAcres": 195, "safeLimit": 215, "demand": "BALANCED", "localYard": "Pulivendula", "localPrice": 1850, "bestYard": "Hyderabad", "bestPrice": 2280},
            {"name": "Turmeric", "nameTe": "పసుపు", "supplyAcres": 110, "safeLimit": 190, "demand": "HIGH DEMAND", "localYard": "Kadapa", "localPrice": 12600, "bestYard": "Duggirala", "bestPrice": 13400},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 125, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Proddatur", "localPrice": 7490, "bestYard": "Adoni", "bestPrice": 7780},
        ],
    },
    "sri_sathya_sai": {
        "id": "sri_sathya_sai", "name": "Sri Sathya Sai", "region": "Rayalaseema",
        "belt": "Puttaparthi / Madakasira / Hindupur", "lat": 14.17, "lon": 77.81,
        "crops": [
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 175, "safeLimit": 240, "demand": "HIGH DEMAND", "localYard": "Madakasira", "localPrice": 7530, "bestYard": "Adoni", "bestPrice": 7780},
            {"name": "Maize", "nameTe": "మొక్కజొన్న", "supplyAcres": 90, "safeLimit": 180, "demand": "HIGH DEMAND", "localYard": "Hindupur", "localPrice": 2250, "bestYard": "Bengaluru", "bestPrice": 2460},
            {"name": "Tamarind", "nameTe": "చింతపండు", "supplyAcres": 85, "safeLimit": 160, "demand": "HIGH DEMAND", "localYard": "Hindupur", "localPrice": 9800, "bestYard": "Guntur", "bestPrice": 10900},
        ],
    },
    "annamayya": {
        "id": "annamayya", "name": "Annamayya", "region": "Rayalaseema",
        "belt": "Madanapalle / Rayachoti / Rajampet", "lat": 13.55, "lon": 78.50,
        "crops": [
            {"cropId": "1", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 230, "safeLimit": 210, "demand": "GLUT RISK", "localYard": "Madanapalle", "localPrice": 1750, "bestYard": "Guntur", "bestPrice": 2150},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 120, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Rayachoti", "localPrice": 7410, "bestYard": "Tirupati", "bestPrice": 7750},
            {"name": "Mango", "nameTe": "మామిడి", "supplyAcres": 115, "safeLimit": 205, "demand": "HIGH DEMAND", "localYard": "Rajampet", "localPrice": 4300, "bestYard": "Tirupati", "bestPrice": 4850},
        ],
    },
    "chittoor": {
        "id": "chittoor", "name": "Chittoor", "region": "Rayalaseema",
        "belt": "Chittoor / Palamaner / Kuppam", "lat": 13.22, "lon": 79.10,
        "crops": [
            {"name": "Mango", "nameTe": "మామిడి", "supplyAcres": 195, "safeLimit": 250, "demand": "BALANCED", "localYard": "Chittoor", "localPrice": 4450, "bestYard": "Chittoor", "bestPrice": 5100},
            {"cropId": "1", "name": "Tomato", "nameTe": "టమాటా", "supplyAcres": 150, "safeLimit": 185, "demand": "BALANCED", "localYard": "Palamaner", "localPrice": 1820, "bestYard": "Madanapalle", "bestPrice": 1980},
            {"name": "Groundnut", "nameTe": "వేరుశనగ", "supplyAcres": 115, "safeLimit": 210, "demand": "HIGH DEMAND", "localYard": "Chittoor", "localPrice": 7480, "bestYard": "Tirupati", "bestPrice": 7750},
        ],
    },
}

AP_SOIL_CLASSES = {
    "red_sandy_loam": {
        "soilType": "Red Sandy Loam (Chalka)",
        "phRange": "6.2 – 7.2",
        "ph": 6.7,
        "sandPct": 58,
        "clayPct": 18,
        "siltPct": 24,
        "soc": 6.8,
        "texture": "58% Sand / 18% Clay / 24% Silt",
        "waterRetention": "Medium",
        "fitBadge": "Matches Red Loam",
    },
    "black_cotton": {
        "soilType": "Black Cotton Soil (Regur)",
        "phRange": "7.4 – 8.3",
        "ph": 7.8,
        "sandPct": 24,
        "clayPct": 48,
        "siltPct": 28,
        "soc": 7.4,
        "texture": "24% Sand / 48% Clay / 28% Silt",
        "waterRetention": "High",
        "fitBadge": "Ideal for Black Soil",
    },
    "deltaic_alluvial": {
        "soilType": "Deltaic Alluvial",
        "phRange": "6.5 – 7.6",
        "ph": 7.1,
        "sandPct": 32,
        "clayPct": 34,
        "siltPct": 34,
        "soc": 9.2,
        "texture": "32% Sand / 34% Clay / 34% Silt",
        "waterRetention": "High",
        "fitBadge": "Ideal for Alluvial",
    },
    "coastal_sandy": {
        "soilType": "Coastal Sandy & Alluvial",
        "phRange": "6.4 – 7.5",
        "ph": 6.9,
        "sandPct": 62,
        "clayPct": 16,
        "siltPct": 22,
        "soc": 5.9,
        "texture": "62% Sand / 16% Clay / 22% Silt",
        "waterRetention": "Low",
        "fitBadge": "Suited to Coastal Sandy",
    },
    "laterite_red_loam": {
        "soilType": "Laterite & Red Loam",
        "phRange": "5.4 – 6.5",
        "ph": 6.0,
        "sandPct": 48,
        "clayPct": 26,
        "siltPct": 26,
        "soc": 10.4,
        "texture": "48% Sand / 26% Clay / 26% Silt",
        "waterRetention": "Medium",
        "fitBadge": "Ideal for Laterite Loam",
    },
}

DISTRICT_SOIL_OVERRIDES = {
    "srikakulam": {"cls": "coastal_sandy", "agroClimaticZone": "North Coastal Zone (NARP)", "irrigationSource": "Vamsadhara & Nagavali Canals", "suitableCrops": ["paddy", "cashew", "black_gram"]},
    "manyam": {"cls": "red_sandy_loam", "agroClimaticZone": "North Coastal Zone (NARP)", "irrigationSource": "Nagavali & Jhanjhavathi Canals", "suitableCrops": ["maize", "cotton", "paddy"]},
    "vizianagaram": {"cls": "red_sandy_loam", "agroClimaticZone": "North Coastal Zone (NARP)", "irrigationSource": "Thotapalli & Narayanapuram Canals", "suitableCrops": ["mango", "maize", "paddy"]},
    "visakhapatnam": {"cls": "coastal_sandy", "agroClimaticZone": "North Coastal Zone (NARP)", "irrigationSource": "Raiwada & Tank Cascades", "suitableCrops": ["paddy", "tomato", "banana"]},
    "anakapalli": {"cls": "laterite_red_loam", "agroClimaticZone": "North Coastal Zone (NARP)", "irrigationSource": "Tandava & Sarada Canals", "suitableCrops": ["sugarcane", "paddy", "sesame"]},
    "alluri": {"cls": "laterite_red_loam", "agroClimaticZone": "High Altitude & Tribal Zone (NARP)", "irrigationSource": "Hill Streams & Rainfed", "suitableCrops": ["millets", "coffee_pepper", "turmeric"]},
    "kakinada": {"cls": "deltaic_alluvial", "agroClimaticZone": "Godavari Zone (NARP)", "irrigationSource": "Godavari Delta & Yeleru Reservoir", "suitableCrops": ["paddy", "coconut", "oil_palm"]},
    "east_godavari": {"cls": "deltaic_alluvial", "agroClimaticZone": "Godavari Zone (NARP)", "irrigationSource": "Godavari Eastern & Central Canals", "suitableCrops": ["paddy", "banana", "black_gram"]},
    "konaseema": {"cls": "deltaic_alluvial", "agroClimaticZone": "Godavari Zone (NARP)", "irrigationSource": "Godavari Central Delta Canals", "suitableCrops": ["paddy", "coconut", "banana"]},
    "eluru": {"cls": "red_sandy_loam", "agroClimaticZone": "Krishna-Godavari Zone (NARP)", "irrigationSource": "Chintalapudi Lift & Tube Wells", "suitableCrops": ["oil_palm", "mango", "maize", "chilli", "tomato"]},
    "west_godavari": {"cls": "deltaic_alluvial", "agroClimaticZone": "Godavari Zone (NARP)", "irrigationSource": "Godavari Western Delta Canals", "suitableCrops": ["paddy", "black_gram", "coconut"]},
    "ntr": {"cls": "red_sandy_loam", "agroClimaticZone": "Krishna Zone (NARP)", "irrigationSource": "Nagarjuna Sagar Left Canal & Borewells", "suitableCrops": ["cotton", "maize", "tomato"]},
    "krishna": {"cls": "deltaic_alluvial", "agroClimaticZone": "Krishna Zone (NARP)", "irrigationSource": "Prakasam Barrage Krishna Delta Canals", "suitableCrops": ["paddy", "black_gram", "maize"]},
    "palnadu": {"cls": "black_cotton", "agroClimaticZone": "Krishna Zone (NARP)", "irrigationSource": "Nagarjuna Sagar Right Canal", "suitableCrops": ["cotton", "chilli", "red_gram"]},
    "guntur": {"cls": "black_cotton", "agroClimaticZone": "Krishna Zone (NARP)", "irrigationSource": "Krishna Western Delta & Nagarjuna Sagar", "suitableCrops": ["chilli", "paddy", "turmeric"]},
    "bapatla": {"cls": "coastal_sandy", "agroClimaticZone": "Krishna Zone (NARP)", "irrigationSource": "Krishna Western Delta & Nizampatnam Canal", "suitableCrops": ["paddy", "groundnut", "black_gram"]},
    "prakasam": {"cls": "black_cotton", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Nagarjuna Sagar & Gundlakamma", "suitableCrops": ["bengal_gram", "tobacco", "paddy"]},
    "nellore": {"cls": "coastal_sandy", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Pennar Delta & Somasila Reservoir", "suitableCrops": ["paddy", "lemon", "groundnut"]},
    "tirupati": {"cls": "red_sandy_loam", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Telugu Ganga & Tank Cascades", "suitableCrops": ["groundnut", "mango", "paddy"]},
    "kurnool": {"cls": "black_cotton", "agroClimaticZone": "Scarce Rainfall Zone (NARP)", "irrigationSource": "Tungabhadra LLC & K.C. Canal", "suitableCrops": ["cotton", "onion", "groundnut"]},
    "nandyal": {"cls": "black_cotton", "agroClimaticZone": "Scarce Rainfall Zone (NARP)", "irrigationSource": "Srisailam Right Branch & K.C. Canal", "suitableCrops": ["bengal_gram", "paddy", "maize"]},
    "anantapur": {"cls": "red_sandy_loam", "agroClimaticZone": "Scarce Rainfall Zone (NARP)", "irrigationSource": "HLC Canal & Drip Borewells", "suitableCrops": ["groundnut", "banana", "sweet_orange"]},
    "kadapa": {"cls": "black_cotton", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Galeru-Nagari & Pulivendula Branch Canal", "suitableCrops": ["banana", "turmeric", "groundnut"]},
    "sri_sathya_sai": {"cls": "red_sandy_loam", "agroClimaticZone": "Scarce Rainfall Zone (NARP)", "irrigationSource": "HNSS Canal & Borewells", "suitableCrops": ["groundnut", "maize", "tamarind"]},
    "annamayya": {"cls": "red_sandy_loam", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Minor Irrigation Tanks & Borewells", "suitableCrops": ["tomato", "groundnut", "mango"]},
    "chittoor": {"cls": "red_sandy_loam", "agroClimaticZone": "Southern Zone (NARP)", "irrigationSource": "Tanks & Borewells", "suitableCrops": ["mango", "tomato", "groundnut"]},
}

for _did, _dist in AP_DISTRICTS_CATALOG.items():
    _ov = DISTRICT_SOIL_OVERRIDES.get(_did, DISTRICT_SOIL_OVERRIDES["eluru"])
    _base = AP_SOIL_CLASSES.get(_ov["cls"], AP_SOIL_CLASSES["red_sandy_loam"])
    _dist["soilType"] = _base["soilType"]
    _dist["soilMeta"] = {
        "phRange": _base["phRange"],
        "ph": _base["ph"],
        "sandPct": _base["sandPct"],
        "clayPct": _base["clayPct"],
        "siltPct": _base["siltPct"],
        "soc": _base["soc"],
        "texture": _base["texture"],
        "waterRetention": _base["waterRetention"],
        "agroClimaticZone": _ov["agroClimaticZone"],
        "irrigationSource": _ov["irrigationSource"],
        "suitableCrops": list(_ov["suitableCrops"]),
        "fitBadge": _base["fitBadge"],
    }


def get_crop_soil_fit(district, crop_key):
    soil_meta = (district or {}).get("soilMeta") or {}
    suitable = soil_meta.get("suitableCrops") or []
    is_primary = crop_key in suitable
    return {
        "isPrimary": is_primary,
        "label": soil_meta.get("fitBadge", "Soil Matched") if is_primary else "Adaptable (Managed)",
    }

AP_LOCATION_ALIASES = {
    # Eluru District (including Pothavarappadu / Agiripalli / Nuzvid belt)
    "pothavarappadu": "eluru", "pothavarapadu": "eluru", "pothavarampadu": "eluru",
    "podurupalle": "eluru", "potoveripadu": "eluru", "pothavaram": "eluru", "pothavaram padu": "eluru",
    "agiripalli": "eluru", "nuzvid": "eluru", "eluru": "eluru", "pedavegi": "eluru",
    "chintalapudi": "eluru", "jangareddygudem": "eluru", "పోతవరప్పాడు": "eluru",
    "పోతవరంపాడు": "eluru", "పోతువరప్పాడు": "eluru", "ఆగిరిపల్లి": "eluru", "నూజివీడు": "eluru", "ఏలూరు": "eluru",
    # NTR & Krishna
    "vijayawada": "ntr", "ntr": "ntr", "mylavaram": "ntr", "nandigama": "ntr", "jaggayyapeta": "ntr", "విజయవాడ": "ntr",
    "gannavaram": "krishna", "mustabada": "krishna", "machilipatnam": "krishna", "gudivada": "krishna", "krishna": "krishna", "ముస్తాబాద": "krishna",
    # Godavari Delta
    "kakinada": "kakinada", "peddapuram": "kakinada", "tuni": "kakinada", "కాకినాడ": "kakinada",
    "rajahmundry": "east_godavari", "rajamahendravaram": "east_godavari", "kovvur": "east_godavari", "east godavari": "east_godavari", "రాజమండ్రి": "east_godavari",
    "amalapuram": "konaseema", "ramachandrapuram": "konaseema", "razole": "konaseema", "konaseema": "konaseema",
    "bhimavaram": "west_godavari", "tadepalligudem": "west_godavari", "tanuku": "west_godavari", "west godavari": "west_godavari",
    # North Coastal
    "visakhapatnam": "visakhapatnam", "vizag": "visakhapatnam", "bheemunipatnam": "visakhapatnam", "విశాఖపట్నం": "visakhapatnam",
    "anakapalli": "anakapalli", "narsipatnam": "anakapalli", "yelamanchili": "anakapalli",
    "srikakulam": "srikakulam", "amadalavalasa": "srikakulam", "palasa": "srikakulam",
    "vizianagaram": "vizianagaram", "bobbili": "vizianagaram", "cheepurupalli": "vizianagaram",
    "parvathipuram": "manyam", "manyam": "manyam", "salur": "manyam", "palakonda": "manyam",
    "paderu": "alluri", "araku": "alluri", "araku valley": "alluri", "chintapalli": "alluri", "alluri": "alluri",
    # Guntur / Palnadu / South Coastal
    "guntur": "guntur", "tenali": "guntur", "duggirala": "guntur", "mangalagiri": "guntur", "గుంటూరు": "guntur", "తెనాలి": "guntur",
    "palnadu": "palnadu", "narasaraopet": "palnadu", "krosuru": "palnadu", "piduguralla": "palnadu", "chilakaluripet": "palnadu",
    "bapatla": "bapatla", "chirala": "bapatla", "repalle": "bapatla",
    "ongole": "prakasam", "prakasam": "prakasam", "darsi": "prakasam", "markapur": "prakasam",
    "nellore": "nellore", "spsr nellore": "nellore", "kavali": "nellore", "gudur": "nellore",
    "tirupati": "tirupati", "srikalahasti": "tirupati", "sullurpeta": "tirupati", "తిరుపతి": "tirupati",
    # Rayalaseema
    "madanapalle": "annamayya", "annamayya": "annamayya", "rayachoti": "annamayya", "rajampet": "annamayya", "మదనపల్లె": "annamayya",
    "chittoor": "chittoor", "palamaner": "chittoor", "kuppam": "chittoor",
    "kurnool": "kurnool", "adoni": "kurnool", "pattikonda": "kurnool", "కర్నూలు": "kurnool",
    "nandyal": "nandyal", "banaganapalle": "nandyal", "allagadda": "nandyal",
    "anantapur": "anantapur", "tadipatri": "anantapur", "gooty": "anantapur", "అనంతపురం": "anantapur",
    "kadapa": "kadapa", "ysr kadapa": "kadapa", "proddatur": "kadapa", "pulivendula": "kadapa", "కడప": "kadapa",
    "puttaparthi": "sri_sathya_sai", "madakasira": "sri_sathya_sai", "hindupur": "sri_sathya_sai", "sri sathya sai": "sri_sathya_sai",
}


def as_indexed_dict(value):
    """Normalize Firebase RTDB responses (dicts or integer-indexed lists) to {str_key: item}."""
    if isinstance(value, dict):
        return {str(k): v for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return {str(i): v for i, v in enumerate(value) if v is not None}
    return {}


def database_url():
    raw = os.getenv("FIREBASE_DATABASE_URL", DEFAULT_FIREBASE_URL).strip()
    return (raw or DEFAULT_FIREBASE_URL).rstrip("/")


def _endpoint(path=""):
    clean = str(path or "").strip("/")
    base = database_url()
    return f"{base}/{clean}.json" if clean else f"{base}/.json"


def _get_service_credentials():
    raw = (os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
    if not raw:
        return None
    with _CRED_LOCK:
        if _CRED_CACHE["raw"] == raw:
            return _CRED_CACHE["creds"]
        creds = None
        try:
            from google.oauth2 import service_account

            if raw.startswith("{"):
                info = json.loads(raw)
                creds = service_account.Credentials.from_service_account_info(info, scopes=FIREBASE_SCOPES)
            else:
                path = Path(raw)
                if path.is_file():
                    creds = service_account.Credentials.from_service_account_file(str(path), scopes=FIREBASE_SCOPES)
        except Exception as err:
            _LOGGER.warning("Could not load Firebase service account credentials (%s)", type(err).__name__)
            creds = None
        _CRED_CACHE["raw"] = raw
        _CRED_CACHE["creds"] = creds
        return creds


def auth_headers():
    """Return Bearer OAuth2 headers for Firebase RTDB when service account credentials are configured."""
    creds = _get_service_credentials()
    if not creds:
        return {}
    with _CRED_LOCK:
        try:
            if not creds.valid or not creds.token:
                from google.auth.transport.requests import Request

                creds.refresh(Request())
            if creds.token:
                return {"Authorization": f"Bearer {creds.token}"}
        except Exception as err:
            _LOGGER.warning("Firebase access token refresh failed (%s)", type(err).__name__)
    return {}


async def async_auth_headers():
    creds = _get_service_credentials()
    if not creds:
        return {}
    if creds.valid and creds.token:
        return {"Authorization": f"Bearer {creds.token}"}
    return await asyncio.to_thread(auth_headers)


async def rtdb_get(path=""):
    try:
        headers = await async_auth_headers()
        async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
            res = await client.get(_endpoint(path), headers=headers)
            res.raise_for_status()
            return res.json()
    except (httpx.HTTPError, ValueError, OSError):
        return None


async def rtdb_put(path, payload):
    try:
        headers = await async_auth_headers()
        async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
            res = await client.put(_endpoint(path), json=payload, headers=headers)
            res.raise_for_status()
            return True
    except (httpx.HTTPError, ValueError, OSError):
        return False


async def rtdb_post(path, payload):
    try:
        headers = await async_auth_headers()
        async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
            res = await client.post(_endpoint(path), json=payload, headers=headers)
            res.raise_for_status()
            body = res.json()
            return body.get("name") if isinstance(body, dict) else None
    except (httpx.HTTPError, ValueError, OSError):
        return None


async def increment_district_crop_voice_acres(district_id, crop_key, delta_acres, base_api_acres=0):
    """Atomically increment /districtCrops/{district_id}/{crop_key}/voiceAcres using Firebase ETags."""
    did = re.sub(r"[^a-z0-9_]+", "", str(district_id or "").casefold())
    ckey = re.sub(r"[^a-z0-9_]+", "", str(crop_key or "").casefold())
    delta = int(round(float(delta_acres)))
    if not did or not ckey or delta <= 0:
        return None
    url = _endpoint(f"districtCrops/{did}/{ckey}")
    try:
        auth = await async_auth_headers()
        async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
            for _ in range(4):
                get_res = await client.get(url, headers={**auth, "X-Firebase-ETag": "true"})
                get_res.raise_for_status()
                etag = get_res.headers.get("ETag")
                current = get_res.json()
                cur_dict = current if isinstance(current, dict) else {}
                api_acres = (
                    int(cur_dict["apiAcres"])
                    if "apiAcres" in cur_dict and cur_dict["apiAcres"] is not None
                    else int(base_api_acres or 0)
                )
                voice_acres = int(cur_dict.get("voiceAcres") or 0) + delta
                next_payload = {
                    "apiAcres": api_acres,
                    "voiceAcres": voice_acres,
                    "lastUpdated": int(time.time() * 1000),
                }
                headers = {**auth, **({"If-Match": etag} if etag else {})}
                put_res = await client.put(url, json=next_payload, headers=headers)
                if put_res.status_code == 412:
                    await asyncio.sleep(0.05)
                    continue
                put_res.raise_for_status()
                return next_payload
    except (httpx.HTTPError, ValueError, TypeError, OSError):
        return None
    return None


async def set_live_call(active, status_text="Idle", selected_district=None):
    payload = {
        "active": bool(active),
        "statusText": str(status_text or ("Live Call" if active else "Idle"))[:120],
        "selectedDistrict": str(selected_district or "") if active else "",
        "lastUpdated": int(time.time() * 1000),
    }
    return await rtdb_put("liveCall", payload)


def summarize_district_crop(entry, persisted=None):
    crop_key = entry.get("cropKey") or normalize_crop_key(entry.get("name"))
    persisted_dict = persisted if isinstance(persisted, dict) else {}
    api_acres = (
        int(persisted_dict["apiAcres"])
        if "apiAcres" in persisted_dict and persisted_dict["apiAcres"] is not None
        else int(entry.get("supplyAcres") or 0)
    )
    voice_acres = int(persisted_dict.get("voiceAcres") or 0)
    safe_limit = max(1, int(entry.get("safeLimit") or 1))
    total_acres = api_acres + voice_acres
    pct = round((total_acres / safe_limit) * 100)
    if pct > 100:
        risk = "GLUT RISK"
    elif pct >= 80:
        risk = "WATCH"
    else:
        risk = "SAFE"
    msp_val = OFFICIAL_CACP_MSP_2026_27.get(crop_key)
    return {
        **entry,
        "cropKey": crop_key,
        "apiAcres": api_acres,
        "voiceAcres": voice_acres,
        "supplyAcres": total_acres,
        "totalAcres": total_acres,
        "safeLimit": safe_limit,
        "saturationPct": pct,
        "riskLevel": risk,
        "demand": "GLUT RISK" if pct > 100 else ("BALANCED" if pct >= 80 else entry.get("demand", "HIGH DEMAND")),
        "msp2026_27": msp_val,
        "mspLabel": f"CACP 2026-27 Official MSP INR {msp_val}/qtl" if msp_val else "No Govt MSP",
    }


def _nearest_ap_district(lat, lon):
    best_id = "eluru"
    best_dist = float("inf")
    for did, d in AP_DISTRICTS_CATALOG.items():
        dist = math.hypot(lat - d["lat"], lon - d["lon"])
        if dist < best_dist:
            best_dist = dist
            best_id = did
    return best_id


async def resolve_ap_location(location_text):
    """Map an AP village, mandal, town, or district to its official AP district + coords."""
    raw = str(location_text or "").strip()
    norm = re.sub(r"\s+", " ", raw.casefold())

    if norm in AP_LOCATION_ALIASES:
        did = AP_LOCATION_ALIASES[norm]
        return {**AP_DISTRICTS_CATALOG[did], "query": raw, "matchedVia": "dictionary"}

    for alias, did in sorted(AP_LOCATION_ALIASES.items(), key=lambda kv: -len(kv[0])):
        if alias in norm or norm in alias:
            return {**AP_DISTRICTS_CATALOG[did], "query": raw, "matchedVia": "dictionary"}

    for did, dist in AP_DISTRICTS_CATALOG.items():
        if dist["name"].casefold() in norm or did in norm:
            return {**dist, "query": raw, "matchedVia": "dictionary"}

    # Fuzzy match speech-to-text variants (e.g. "potoveripadu gramam" -> "pothavarappadu")
    alias_keys = list(AP_LOCATION_ALIASES.keys())
    tokens = [tok for tok in re.split(r"[\s,;/.-]+", norm) if len(tok) >= 4]
    for candidate in [norm, *tokens]:
        close = difflib.get_close_matches(candidate, alias_keys, n=1, cutoff=0.72)
        if close:
            did = AP_LOCATION_ALIASES[close[0]]
            return {**AP_DISTRICTS_CATALOG[did], "query": raw, "matchedVia": "fuzzy-dictionary"}

    # Fallback: Open-Meteo Geocoding -> match admin2 or nearest AP district centroid
    if raw:
        try:
            async with httpx.AsyncClient(timeout=2.5, trust_env=False) as client:
                res = await client.get(
                    GEOCODE_URL,
                    params={"name": raw, "count": 3, "countryCode": "IN", "language": "en"},
                )
                res.raise_for_status()
                results = res.json().get("results") or []
                ap_hit = next(
                    (r for r in results if "andhra pradesh" in str(r.get("admin1", "")).casefold()),
                    results[0] if results else None,
                )
                if ap_hit:
                    admin2 = str(ap_hit.get("admin2", "")).casefold()
                    for alias, did in AP_LOCATION_ALIASES.items():
                        if alias in admin2:
                            return {
                                **AP_DISTRICTS_CATALOG[did],
                                "lat": float(ap_hit.get("latitude", AP_DISTRICTS_CATALOG[did]["lat"])),
                                "lon": float(ap_hit.get("longitude", AP_DISTRICTS_CATALOG[did]["lon"])),
                                "query": raw,
                                "matchedVia": "open-meteo-geocoding",
                            }
                    lat = float(ap_hit["latitude"])
                    lon = float(ap_hit["longitude"])
                    nearest_id = _nearest_ap_district(lat, lon)
                    return {
                        **AP_DISTRICTS_CATALOG[nearest_id],
                        "lat": lat,
                        "lon": lon,
                        "query": raw,
                        "matchedVia": "open-meteo-nearest-district",
                    }
        except (httpx.HTTPError, ValueError, KeyError, TypeError, OSError):
            pass

    return None


def india_time_label():
    return datetime.now(INDIA).strftime("%I:%M %p").lstrip("0")


async def fetch_dashboard_context():
    try:
        district_crops_raw, farmers_raw, weather, soil, market_meta, selected_district = await asyncio.wait_for(
            asyncio.gather(
                rtdb_get("districtCrops"),
                rtdb_get("farmers"),
                rtdb_get("weather"),
                rtdb_get("soil"),
                rtdb_get("marketMeta"),
                rtdb_get("selectedDistrict"),
            ),
            timeout=3.0,
        )
    except (TimeoutError, OSError):
        district_crops_raw = farmers_raw = weather = soil = market_meta = selected_district = None
    return {
        "districtCrops": district_crops_raw if isinstance(district_crops_raw, dict) else {},
        "farmers": as_indexed_dict(farmers_raw),
        "weather": weather if isinstance(weather, dict) else {},
        "soil": soil if isinstance(soil, dict) else {},
        "marketMeta": market_meta if isinstance(market_meta, dict) else {},
        "selectedDistrict": selected_district if isinstance(selected_district, str) else "eluru",
        "districts": AP_DISTRICTS_CATALOG,
    }
