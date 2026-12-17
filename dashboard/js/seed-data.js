// Initial realistic Andhra Pradesh baseline data & official 2026-27 CACP Kharif MSPs

export function createSeedData() {
  const now = Date.now();
  return {
    // Per-district, per-crop live deltas stored under /districtCrops/{districtId}/{cropKey}
    // Starts empty so every district starts with real voiceAcres = 0 until calls/logs arrive
    districtCrops: {},
    selectedDistrict: "eluru",
    weather: {
      district: "Eluru",
      tempC: 31,
      humidityPct: 62,
      windKmh: 11,
      rainProb24h: 20,
      sprayStatus: "GO",
      advisoryEn:
        "Clear weather with light wind at 11 km/h. Safe for spraying and sowing today.",
      advisoryTe:
        "వాతావరణం అనుకూలంగా ఉంది. గాలి వేగం గంటకు 11 కిలోమీటర్లు. ఈరోజు పిచికారీ మరియు విత్తనాలకు సురక్షితం.",
      updatedAt: "Baseline"
    },
    soil: {
      district: "Eluru",
      soilType: "Red Sandy Loam (Chalka)",
      ph: 6.7,
      phRange: "6.2 – 7.2",
      sandPct: 58,
      clayPct: 18,
      siltPct: 24,
      soc: 6.8,
      texture: "58% Sand / 18% Clay / 24% Silt",
      waterRetention: "Medium",
      agroClimaticZone: "Krishna-Godavari Zone (NARP)",
      irrigationSource: "Chintalapudi Lift & Tube Wells",
      soilPropsSource: "District Soil Baseline",
      surfaceMoisturePct: 21,
      rootMoisturePct: 24,
      soilTempC: 28,
      et0Mm: 4.1,
      rain24hMm: 0.2,
      irrigationStatus: "LIGHT_WATER",
      irrigationEn:
        "Root-zone moisture is 24% with 4.1 mm daily crop water loss. Apply light supplementary irrigation if crops are flowering.",
      irrigationTe:
        "వేర్ల దగ్గర నేల తేమ 24% మరియు రోజువారీ నీటి నష్టం 4.1 మి.మీ. ఉంది. పూత దశలో ఉంటే తేలికపాటి తడి ఇవ్వండి.",
      updatedAt: "Baseline"
    },
    marketMeta: {
      sourceLabel: "Cached AP Mandi Feed",
      sourceKind: "backup",
      updatedAt: "Baseline"
    },
    farmers: {
      "1001": {
        name: "Rama Rao",
        village: "Pothavarappadu",
        district: "Eluru",
        crop: "Tomato",
        acres: 3,
        eCropVerified: true,
        pmfbyEligible: true
      },
      "1002": {
        name: "Lakshmi Narayana",
        village: "Agiripalli",
        district: "Eluru",
        crop: "Cotton",
        acres: 5,
        eCropVerified: true,
        pmfbyEligible: true
      },
      "1003": {
        name: "Venkatesh",
        village: "Nuzvid",
        district: "Eluru",
        crop: "Chilli",
        acres: 2,
        eCropVerified: false,
        pmfbyEligible: false
      }
    },
    records: {
      seed_1: {
        districtId: "eluru",
        districtName: "Eluru",
        village: "Pothavarappadu",
        cropKey: "tomato",
        cropName: "Tomato",
        acres: 30,
        source: "API Sync",
        verified: true,
        time: "09:40 AM",
        ts: now - 15 * 60 * 1000
      },
      seed_2: {
        districtId: "eluru",
        districtName: "Eluru",
        village: "Agiripalli",
        cropKey: "chilli",
        cropName: "Chilli",
        acres: 25,
        source: "API Sync",
        verified: true,
        time: "09:15 AM",
        ts: now - 40 * 60 * 1000
      }
    },
    liveCall: {
      active: false,
      statusText: "Idle",
      selectedDistrict: "",
      lastUpdated: 0
    }
  };
}
