// Live Open-Meteo Forecast & Soil Moisture API client + Spray/Irrigation Rule Engines
// Supports dynamic district coordinates (defaults to Eluru / Pothavarappadu: 16.71, 81.10)

const DEFAULT_LAT = 16.71;
const DEFAULT_LON = 81.10;
const REQUEST_TIMEOUT_MS = 6000;
const SOILGRIDS_TIMEOUT_MS = 3000;
const soilGridsCache = new Map();

function getCurrentIstHourKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false
  }).formatToParts(new Date());

  const get = (type) => parts.find((p) => p.type === type)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:00`;
}

async function fetchWithTimeout(url, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: "no-store", signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSoilGridsProperties({
  lat = DEFAULT_LAT,
  lon = DEFAULT_LON,
  soilType = "Red Sandy Loam (Chalka)",
  soilMeta = {}
} = {}) {
  const cacheKey = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
  if (soilGridsCache.has(cacheKey)) {
    return soilGridsCache.get(cacheKey);
  }

  const fallback = {
    soilType,
    ph: Number(soilMeta.ph ?? 6.7),
    phRange: soilMeta.phRange || "6.2 – 7.2",
    sandPct: Number(soilMeta.sandPct ?? 58),
    clayPct: Number(soilMeta.clayPct ?? 18),
    siltPct: Number(soilMeta.siltPct ?? 24),
    soc: Number(soilMeta.soc ?? 6.8),
    texture: soilMeta.texture || "58% Sand / 18% Clay / 24% Silt",
    waterRetention: soilMeta.waterRetention || "Medium",
    agroClimaticZone: soilMeta.agroClimaticZone || "Andhra Pradesh NARP Zone",
    irrigationSource: soilMeta.irrigationSource || "Canals & Borewells",
    suitableCrops: Array.isArray(soilMeta.suitableCrops) ? soilMeta.suitableCrops : [],
    soilPropsSource: "District Soil Baseline"
  };

  try {
    const url = `https://rest.isric.org/soilgrids/v2.0/properties/query?lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(
      lon
    )}&property=phh2o&property=clay&property=sand&property=silt&property=soc&depth=0-5cm&value=mean`;
    const response = await fetchWithTimeout(url, SOILGRIDS_TIMEOUT_MS);
    if (!response.ok) {
      throw new Error(`SoilGrids HTTP ${response.status}`);
    }
    const payload = await response.json();
    const layers = Array.isArray(payload?.properties?.layers)
      ? payload.properties.layers
      : [];

    const readDiv10 = (propName) => {
      const layer = layers.find((l) => l?.name === propName);
      const mean = layer?.depths?.[0]?.values?.mean;
      return typeof mean === "number" && Number.isFinite(mean) && mean > 0
        ? Math.round((mean / 10) * 10) / 10
        : null;
    };

    const livePh = readDiv10("phh2o");
    const liveClay = readDiv10("clay");
    const liveSand = readDiv10("sand");
    const liveSilt = readDiv10("silt");
    const liveSoc = readDiv10("soc");

    const hasAnyLive =
      livePh !== null || liveClay !== null || liveSand !== null || liveSilt !== null || liveSoc !== null;

    const sandPct = liveSand ?? fallback.sandPct;
    const clayPct = liveClay ?? fallback.clayPct;
    const siltPct = liveSilt ?? fallback.siltPct;

    const merged = {
      ...fallback,
      ph: livePh ?? fallback.ph,
      sandPct,
      clayPct,
      siltPct,
      soc: liveSoc ?? fallback.soc,
      texture: `${sandPct}% Sand / ${clayPct}% Clay / ${siltPct}% Silt`,
      soilPropsSource: hasAnyLive ? "ISRIC SoilGrids (0–5cm)" : fallback.soilPropsSource
    };
    if (hasAnyLive) {
      soilGridsCache.set(cacheKey, merged);
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function evaluateSprayStatus({ tempC, windKmh, rainProb24h }) {
  if (rainProb24h >= 50 || windKmh > 15) {
    const reasonEn =
      rainProb24h >= 50
        ? `High rain chance (${rainProb24h}%)`
        : `Strong wind (${windKmh} km/h)`;
    const reasonTe =
      rainProb24h >= 50
        ? `వర్షం పడే అవకాశం ఎక్కువ (${rainProb24h}%)`
        : `గాలి వేగం ఎక్కువ (గంటకు ${windKmh} కి.మీ.)`;

    return {
      sprayStatus: "AVOID",
      advisoryEn: `Avoid spraying today: ${reasonEn} risks wash-off or drift.`,
      advisoryTe: `ఈరోజు పిచికారీ చేయవద్దు: ${reasonTe} వల్ల మందు వృథా అవుతుంది.`
    };
  }

  if ((rainProb24h >= 25 && rainProb24h <= 49) || tempC > 38) {
    const reasonEn =
      tempC > 38
        ? `High heat (${tempC}°C)`
        : `Moderate rain chance (${rainProb24h}%)`;
    const reasonTe =
      tempC > 38
        ? `ఎండ తీవ్రత ఎక్కువ (${tempC}°C)`
        : `వర్షం పడే అవకాశం (${rainProb24h}%)`;

    return {
      sprayStatus: "CAUTION",
      advisoryEn: `Spray with caution: ${reasonEn}. Prefer early morning or evening.`,
      advisoryTe: `జాగ్రత్తగా పిచికారీ చేయండి: ${reasonTe}. ఉదయం లేదా సాయంత్రం మాత్రమే చేయండి.`
    };
  }

  return {
    sprayStatus: "GO",
    advisoryEn: `Clear weather with light wind at ${windKmh} km/h and ${rainProb24h}% rain chance. Safe for spraying and sowing today.`,
    advisoryTe: `వాతావరణం అనుకూలంగా ఉంది. గాలి వేగం గంటకు ${windKmh} కి.మీ., వర్షం అవకాశం ${rainProb24h}%. ఈరోజు పిచికారీ మరియు విత్తనాలకు సురక్షితం.`
  };
}

export function evaluateIrrigationStatus({ rootMoisturePct, et0Mm, rain24hMm }) {
  if (rain24hMm >= 5 || rootMoisturePct >= 32) {
    const reasonEn =
      rain24hMm >= 5
        ? `expected 24h rainfall of ${rain24hMm} mm`
        : `sufficient root-zone moisture at ${rootMoisturePct}%`;
    const reasonTe =
      rain24hMm >= 5
        ? `24 గంటల్లో ${rain24hMm} మి.మీ. వర్షం అంచనా`
        : `వేర్ల దగ్గర ${rootMoisturePct}% తగినంత తేమ`;

    return {
      irrigationStatus: "SKIP_IRRIGATION",
      irrigationEn: `Skip irrigation today due to ${reasonEn}. Save pump water and electricity.`,
      irrigationTe: `ఈరోజు నీటిపారుదల ఆపండి: ${reasonTe} ఉంది. నీరు మరియు కరెంటు ఆదా చేయండి.`
    };
  }

  if (rootMoisturePct < 20 || (rootMoisturePct < 26 && et0Mm >= 4.5 && rain24hMm < 2)) {
    return {
      irrigationStatus: "IRRIGATE",
      irrigationEn: `Irrigate crops today: root-zone moisture is low at ${rootMoisturePct}% with ${et0Mm} mm crop water loss.`,
      irrigationTe: `ఈరోజు పంటలకు నీరు పెట్టండి: వేర్ల దగ్గర తేమ ${rootMoisturePct}% కు తగ్గింది మరియు నీటి నష్టం ${et0Mm} మి.మీ. ఉంది.`
    };
  }

  return {
    irrigationStatus: "LIGHT_WATER",
    irrigationEn: `Apply light watering only if needed: root-zone moisture is ${rootMoisturePct}% with ${et0Mm} mm daily water loss.`,
    irrigationTe: `అవసరమైతే మాత్రమే తేలికపాటి తడి ఇవ్వండి: వేర్ల దగ్గర తేమ ${rootMoisturePct}% మరియు రోజువారీ నీటి నష్టం ${et0Mm} మి.మీ. ఉంది.`
  };
}

export async function fetchLiveWeather(
  fallbackWeather = null,
  { lat = DEFAULT_LAT, lon = DEFAULT_LON, districtName = "Eluru" } = {}
) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lon
    )}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=precipitation_probability_max,temperature_2m_max,wind_speed_10m_max&timezone=Asia/Kolkata&forecast_days=3`;

    const response = await fetchWithTimeout(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }
    const payload = await response.json();
    const current = payload.current || {};
    const daily = payload.daily || {};

    const tempC = Math.round(Number(current.temperature_2m ?? 31));
    const humidityPct = Math.round(Number(current.relative_humidity_2m ?? 60));
    const windKmh = Math.round(Number(current.wind_speed_10m ?? 10));
    const rainProb24h = Math.round(
      Number((daily.precipitation_probability_max && daily.precipitation_probability_max[0]) ?? 15)
    );

    const ruleResult = evaluateSprayStatus({ tempC, windKmh, rainProb24h });
    const nowStr = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });

    return {
      ok: true,
      weather: {
        district: districtName,
        lat,
        lon,
        tempC,
        humidityPct,
        windKmh,
        rainProb24h,
        sprayStatus: ruleResult.sprayStatus,
        advisoryEn: ruleResult.advisoryEn,
        advisoryTe: ruleResult.advisoryTe,
        updatedAt: `Open-Meteo (${districtName}) • ${nowStr}`
      }
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || "Network unavailable",
      weather: fallbackWeather
        ? {
            ...fallbackWeather,
            district: districtName,
            updatedAt: fallbackWeather.updatedAt || `Cached (${districtName})`
          }
        : null
    };
  }
}

export async function fetchLiveSoil(
  fallbackSoil = null,
  {
    lat = DEFAULT_LAT,
    lon = DEFAULT_LON,
    districtName = "Eluru",
    soilType = "Red Sandy Loam (Chalka)",
    soilMeta = {}
  } = {}
) {
  const soilPropsPromise = fetchSoilGridsProperties({ lat, lon, soilType, soilMeta });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lon
    )}&hourly=soil_moisture_0_to_1cm,soil_moisture_3_to_9cm,soil_temperature_6cm&daily=et0_fao_evapotranspiration,precipitation_sum&timezone=Asia/Kolkata&forecast_days=2`;

    const [response, soilProps] = await Promise.all([
      fetchWithTimeout(url),
      soilPropsPromise
    ]);
    if (!response.ok) {
      throw new Error(`Open-Meteo Soil HTTP ${response.status}`);
    }
    const payload = await response.json();
    const hourly = payload.hourly || {};
    const daily = payload.daily || {};

    const times = Array.isArray(hourly.time) ? hourly.time : [];
    const targetKey = getCurrentIstHourKey();
    let hourIdx = times.indexOf(targetKey);
    if (hourIdx < 0) hourIdx = 0;

    const surfaceRaw = Number(hourly.soil_moisture_0_to_1cm?.[hourIdx] ?? 0.2);
    const rootRaw = Number(hourly.soil_moisture_3_to_9cm?.[hourIdx] ?? 0.24);
    const soilTempRaw = Number(hourly.soil_temperature_6cm?.[hourIdx] ?? 28);
    const et0Raw = Number(daily.et0_fao_evapotranspiration?.[0] ?? 4.0);
    const rain24hRaw = Number(daily.precipitation_sum?.[0] ?? 0);

    const surfaceMoisturePct = Math.round(surfaceRaw * 100);
    const rootMoisturePct = Math.round(rootRaw * 100);
    const soilTempC = Math.round(soilTempRaw * 10) / 10;
    const et0Mm = Math.round(et0Raw * 10) / 10;
    const rain24hMm = Math.round(rain24hRaw * 10) / 10;

    const ruleResult = evaluateIrrigationStatus({
      rootMoisturePct,
      et0Mm,
      rain24hMm
    });

    const nowStr = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });

    return {
      ok: true,
      soil: {
        district: districtName,
        lat,
        lon,
        ...soilProps,
        surfaceMoisturePct,
        rootMoisturePct,
        soilTempC,
        et0Mm,
        rain24hMm,
        irrigationStatus: ruleResult.irrigationStatus,
        irrigationEn: ruleResult.irrigationEn,
        irrigationTe: ruleResult.irrigationTe,
        updatedAt: `Open-Meteo Soil (${districtName}) • ${nowStr}`
      }
    };
  } catch (err) {
    const soilProps = await soilPropsPromise;
    return {
      ok: false,
      error: err?.message || "Network unavailable",
      soil: fallbackSoil
        ? {
            ...fallbackSoil,
            ...soilProps,
            district: districtName,
            updatedAt: fallbackSoil.updatedAt || `Cached (${districtName})`
          }
        : {
            district: districtName,
            ...soilProps,
            updatedAt: `Profile (${districtName})`
          }
    };
  }
}
