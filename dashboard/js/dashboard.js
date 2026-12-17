import { getDbClient, isDemoMode } from "./firebase-config.js?v=6";
import { createSeedData } from "./seed-data.js?v=6";
import { fetchLiveWeather, fetchLiveSoil } from "./weather-api.js?v=6";
import { CropSaturationChart } from "./chart-manager.js?v=6";
import {
  AP_REGIONS,
  AP_DISTRICTS,
  OFFICIAL_CACP_MSP_2026_27,
  normalizeCropKey,
  getCropSoilFit
} from "./ap-districts.js?v=6";

// Optional user-supplied data.gov.in key stored locally in browser (never committed)
const DATA_GOV_RESOURCE_URL =
  "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";

function getDataGovApiKey() {
  try {
    return (
      localStorage.getItem("sowsafe_data_gov_api_key") ||
      window.SOWSAFE_DATA_GOV_API_KEY ||
      ""
    ).trim();
  } catch {
    return "";
  }
}

const els = {
  demoBanner: document.getElementById("demo-banner"),
  dismissDemoBanner: document.getElementById("dismiss-demo-banner"),
  syncModePill: document.getElementById("sync-mode-pill"),
  liveCallBanner: document.getElementById("live-call-banner"),
  liveCallText: document.getElementById("live-call-text"),
  btnSyncEcrop: document.getElementById("btn-sync-ecrop"),
  btnSyncAgmarknet: document.getElementById("btn-sync-agmarknet"),
  btnFetchWeather: document.getElementById("btn-fetch-weather"),
  btnResetDemo: document.getElementById("btn-reset-demo"),
  cropCardsGrid: document.getElementById("crop-cards-grid"),
  cardsContextPill: document.getElementById("cards-context-pill"),
  chartContextPill: document.getElementById("chart-context-pill"),
  saferContextPill: document.getElementById("safer-context-pill"),
  officerDistrictPill: document.getElementById("officer-district-pill"),
  regionFilterPills: document.getElementById("region-filter-pills"),
  apDistrictSvg: document.getElementById("ap-district-svg"),
  detailDistrictName: document.getElementById("detail-district-name"),
  detailRegionBadge: document.getElementById("detail-region-badge"),
  detailSoilBadge: document.getElementById("detail-soil-badge"),
  detailZoneBadge: document.getElementById("detail-zone-badge"),
  detailCallerPill: document.getElementById("detail-caller-pill"),
  detailBelt: document.getElementById("detail-belt"),
  detailRiskBadge: document.getElementById("detail-risk-badge"),
  detailSummary: document.getElementById("detail-summary"),
  detailMarketSource: document.getElementById("detail-market-source"),
  detailCropsList: document.getElementById("detail-crops-list"),
  detailCoords: document.getElementById("detail-coords"),
  chartCanvas: document.getElementById("saturation-chart"),
  weatherBadge: document.getElementById("weather-spray-badge"),
  weatherTemp: document.getElementById("weather-temp"),
  weatherWind: document.getElementById("weather-wind"),
  weatherRain: document.getElementById("weather-rain"),
  weatherHumidity: document.getElementById("weather-humidity"),
  weatherAdvisory: document.getElementById("weather-advisory"),
  weatherUpdated: document.getElementById("weather-updated"),
  soilBadge: document.getElementById("soil-irrigation-badge"),
  soilTypeBadge: document.getElementById("soil-type-badge"),
  soilZoneBadge: document.getElementById("soil-zone-badge"),
  soilSurface: document.getElementById("soil-surface"),
  soilRoot: document.getElementById("soil-root"),
  soilTemp: document.getElementById("soil-temp"),
  soilEt0: document.getElementById("soil-et0"),
  soilPh: document.getElementById("soil-ph"),
  soilTexture: document.getElementById("soil-texture"),
  soilSoc: document.getElementById("soil-soc"),
  soilRetention: document.getElementById("soil-retention"),
  soilAdvisory: document.getElementById("soil-advisory"),
  soilUpdated: document.getElementById("soil-updated"),
  saferCropsList: document.getElementById("safer-crops-list"),
  officerForm: document.getElementById("officer-entry-form"),
  officerVillage: document.getElementById("officer-village"),
  officerCrop: document.getElementById("officer-crop"),
  officerSource: document.getElementById("officer-source"),
  officerAcres: document.getElementById("officer-acres"),
  marketSourceBadge: document.getElementById("market-source-badge"),
  marketTableBody: document.getElementById("market-table-body"),
  recordsTableBody: document.getElementById("records-table-body"),
  recordsCount: document.getElementById("records-count"),
  toastContainer: document.getElementById("toast-container")
};

const REGION_DEFAULT_DISTRICT = {
  All: "eluru",
  "North Coastal": "visakhapatnam",
  "Central & Godavari Delta": "eluru",
  "South Coastal": "prakasam",
  Rayalaseema: "kurnool"
};

const GOV_COMMODITY_TERMS = {
  paddy: ["paddy"],
  tomato: ["tomato"],
  chilli: ["chilli", "chili", "chillies"],
  cotton: ["cotton"],
  maize: ["maize"],
  groundnut: ["groundnut"],
  bengal_gram: ["bengal gram", "chana", "gram"],
  black_gram: ["black gram", "urad"],
  red_gram: ["red gram", "arhar", "tur"],
  onion: ["onion"],
  turmeric: ["turmeric"],
  banana: ["banana"],
  mango: ["mango"],
  cashew: ["cashew"],
  coconut: ["coconut"],
  sugarcane: ["sugarcane", "jaggery"],
  sesame: ["sesame", "gingelly", "til"],
  tamarind: ["tamarind"],
  tobacco: ["tobacco"],
  lemon: ["lemon", "lime"],
  millets: ["millet", "ragi", "bajra", "jowar"],
  oil_palm: ["oil palm", "palm"],
  sweet_orange: ["orange", "mosambi"],
  coffee_pepper: ["coffee", "pepper"]
};

let db = null;
let latestState = null;
let chartManager = null;
const prevCropAcres = new Map();
let lastRenderedDistrictForFlash = "eluru";
let dropdownDistrictRendered = "";

let selectedDistrictId = "eluru";
let selectedRegionFilter = "All";
let lastCallerDistrictId = "";
let liveGovRecords = [];

function normalizeIndexedMap(value) {
  if (!value || typeof value !== "object") return {};
  const result = {};
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      if (item && typeof item === "object") {
        result[String(idx)] = item;
      } else if (typeof item === "string" && item.trim()) {
        result[String(idx)] = item;
      }
    });
    return result;
  }
  for (const [key, item] of Object.entries(value)) {
    if (item !== null && item !== undefined) {
      result[String(key)] = item;
    }
  }
  return result;
}

function formatTimeNow() {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

function showToast(message, tone = "emerald") {
  if (!els.toastContainer) return;
  const tones = {
    emerald: "bg-emerald-900 text-emerald-50 border-emerald-700",
    amber: "bg-amber-900 text-amber-50 border-amber-700",
    slate: "bg-slate-900 text-slate-50 border-slate-700",
    red: "bg-red-900 text-red-50 border-red-700"
  };
  const toast = document.createElement("div");
  toast.className = `px-3.5 py-2 rounded-lg border shadow-lg text-xs font-medium transition-opacity duration-300 ${
    tones[tone] || tones.slate
  }`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("opacity-0");
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

function setButtonLoading(btn, isLoading, loadingLabel) {
  if (!btn) return;
  if (!btn.dataset.originalHtml) {
    btn.dataset.originalHtml = btn.innerHTML;
  }
  btn.disabled = isLoading;
  if (isLoading) {
    btn.classList.add("opacity-75", "cursor-wait");
    btn.innerHTML = `<svg class="w-3.5 h-3.5 animate-spin shrink-0" viewBox="0 0 24 24" fill="none"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg><span>${loadingLabel}</span>`;
  } else {
    btn.classList.remove("opacity-75", "cursor-wait");
    btn.innerHTML = btn.dataset.originalHtml;
  }
}

function computeSaturation(crop) {
  const apiAcres = Number(crop?.apiAcres || 0);
  const voiceAcres = Number(crop?.voiceAcres || 0);
  const safeLimit = Math.max(1, Number(crop?.safeLimit || 1));
  const totalAcres = apiAcres + voiceAcres;
  const pct = Math.round((totalAcres / safeLimit) * 100);
  let status = "SAFE";
  if (pct > 100) status = "GLUT RISK";
  else if (pct >= 80) status = "WATCH";
  return { apiAcres, voiceAcres, safeLimit, totalAcres, pct, status };
}

function matchGovMandiForCrop(records, district, cropEntry) {
  const cropKey = cropEntry.cropKey || normalizeCropKey(cropEntry.name);
  const terms = GOV_COMMODITY_TERMS[cropKey] || [cropKey.replace(/_/g, " ")];
  const matched = (records || []).filter((r) => {
    const st = String(r?.state || "").toLowerCase();
    if (st && !st.includes("andhra")) return false;
    const comm = String(r?.commodity || "").toLowerCase();
    return terms.some((t) => comm.includes(t));
  });

  if (!matched.length) {
    return {
      matched: false,
      isOffSeasonRef: true,
      priceSource: "Ref / Off-Season",
      localYard: cropEntry.localYard || district.name,
      localPrice: Number(cropEntry.localPrice || 0),
      bestYard: cropEntry.bestYard || "Guntur",
      bestPrice: Number(cropEntry.bestPrice || cropEntry.localPrice || 0),
      arrivalDate: "Ref / Off-Season"
    };
  }

  // Priority 1: Records reported from the selected district / its villages or yards
  const districtTokens = [
    district.name,
    ...(district.villages || []),
    cropEntry.localYard || ""
  ]
    .map((s) => String(s).toLowerCase().trim())
    .filter((s) => s.length >= 3);

  const districtMatches = matched.filter((r) => {
    const hay = `${r.district || ""} ${r.market || ""}`.toLowerCase();
    return districtTokens.some((tok) => hay.includes(tok));
  });

  const pickPreferred = (pool) => {
    if (cropKey === "paddy") {
      return (
        pool.find((r) => String(r.commodity || "").toLowerCase().includes("common")) ||
        pool.find((r) => String(r.grade || "").toLowerCase() === "faq") ||
        pool[0]
      );
    }
    return pool[0];
  };

  let localRec;
  let priceSource;
  if (districtMatches.length > 0) {
    localRec = pickPreferred(districtMatches);
    priceSource = "District APMC";
  } else {
    localRec = pickPreferred(matched);
    priceSource = "AP State APMC";
  }

  let bestRec = matched[0];
  for (const r of matched) {
    if (Number(r.modal_price || 0) > Number(bestRec.modal_price || 0)) {
      bestRec = r;
    }
  }

  const localPrice = Math.round(Number(localRec.modal_price || cropEntry.localPrice || 0));
  const bestPrice = Math.round(Number(bestRec.modal_price || localPrice));

  return {
    matched: true,
    isOffSeasonRef: false,
    priceSource,
    localYard: localRec.market || localRec.district || cropEntry.localYard,
    localPrice,
    bestYard: bestRec.market || bestRec.district || cropEntry.bestYard,
    bestPrice,
    arrivalDate: localRec.arrival_date || localRec.report_date || "Live Gov API"
  };
}

function getDistrictCropEntries(districtId, state = latestState) {
  const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
  const districtCropsMap = normalizeIndexedMap(
    state?.districtCrops?.[district.id]
  );
  const items = [];

  for (const entry of district.crops || []) {
    const cropKey = entry.cropKey || normalizeCropKey(entry.name);
    const persisted = districtCropsMap[cropKey] || {};

    // Real values only: MoA APY District Baseline + verified apiAcres, and REAL voiceAcres (0 until calls/logs)
    const apiAcres =
      persisted.apiAcres !== undefined
        ? Number(persisted.apiAcres)
        : Number(entry.supplyAcres || 0);
    const voiceAcres =
      persisted.voiceAcres !== undefined ? Number(persisted.voiceAcres) : 0;

    const safeLimit = Math.max(1, Number(entry.safeLimit || 1));
    const totalAcres = apiAcres + voiceAcres;
    const pct = Math.round((totalAcres / safeLimit) * 100);
    const demand =
      pct > 100
        ? "GLUT RISK"
        : pct >= 80
          ? "BALANCED"
          : entry.demand || "HIGH DEMAND";

    let marketInfo = {
      isOffSeasonRef: false,
      priceSource: state?.marketMeta?.sourceKind === "live" ? "Live Gov API" : "APY Ref Rate",
      localYard: entry.localYard || district.name,
      localPrice: Number(entry.localPrice || 0),
      bestYard: entry.bestYard || "Guntur",
      bestPrice: Number(entry.bestPrice || entry.localPrice || 0),
      arrivalDate: "Baseline"
    };

    if (liveGovRecords.length > 0) {
      marketInfo = matchGovMandiForCrop(liveGovRecords, district, entry);
    } else if (persisted.markets && persisted.markets.modalPrice) {
      marketInfo = {
        isOffSeasonRef: Boolean(persisted.markets.isOffSeasonRef),
        priceSource: persisted.markets.priceSource || "Live Gov API",
        localYard: persisted.markets.localYard || marketInfo.localYard,
        localPrice: Number(persisted.markets.modalPrice),
        bestYard: persisted.markets.bestYard || marketInfo.bestYard,
        bestPrice: Number(persisted.markets.bestPrice || persisted.markets.modalPrice),
        arrivalDate: persisted.markets.arrivalDate || "Synced"
      };
    }

    const msp = Object.prototype.hasOwnProperty.call(OFFICIAL_CACP_MSP_2026_27, cropKey)
      ? OFFICIAL_CACP_MSP_2026_27[cropKey]
      : null;

    items.push([
      cropKey,
      {
        cropKey,
        districtId: district.id,
        name: entry.name,
        nameTe: entry.nameTe || "",
        safeLimit,
        apiAcres,
        voiceAcres,
        totalAcres,
        pct,
        demand,
        priceSpike: pct >= 85 || demand === "GLUT RISK",
        msp,
        markets: {
          localYard: marketInfo.localYard,
          modalPrice: marketInfo.localPrice,
          bestYard: marketInfo.bestYard,
          bestPrice: marketInfo.bestPrice,
          isOffSeasonRef: marketInfo.isOffSeasonRef,
          priceSource: marketInfo.priceSource,
          arrivalTrendPct: pct > 100 ? 24 : pct < 55 ? -6 : 4,
          arrivalDate: marketInfo.arrivalDate
        }
      }
    ]);
  }

  return { district, entries: items, cropsMap: Object.fromEntries(items) };
}

function renderLiveCall(liveCall) {
  const active = Boolean(liveCall?.active);
  if (active) {
    els.liveCallBanner.classList.remove("hidden");
    els.liveCallBanner.classList.add("flex");
    els.liveCallText.textContent =
      liveCall.statusText || "LIVE CALL: Farmer connected to Farmer Assist AI";

    const callerDistrict = liveCall.selectedDistrict;
    if (
      callerDistrict &&
      AP_DISTRICTS[callerDistrict] &&
      callerDistrict !== lastCallerDistrictId
    ) {
      lastCallerDistrictId = callerDistrict;
      selectDistrict(callerDistrict, { silentWeather: false });
    }
  } else {
    lastCallerDistrictId = "";
    els.liveCallBanner.classList.add("hidden");
    els.liveCallBanner.classList.remove("flex");
  }
}

function renderCropCards(state, districtId = selectedDistrictId) {
  const { district, entries } = getDistrictCropEntries(districtId, state);
  const visibleEntries = entries;

  if (els.cardsContextPill) {
    els.cardsContextPill.textContent = `${district.name} • ${district.region}`;
  }
  if (els.chartContextPill) {
    els.chartContextPill.textContent = `${district.name} (${entries.length} crops)`;
  }
  if (els.saferContextPill) {
    els.saferContextPill.textContent = district.name;
  }
  if (els.officerDistrictPill) {
    els.officerDistrictPill.textContent = district.name;
  }

  const sameDistrict = lastRenderedDistrictForFlash === district.id;
  const changedKeys = new Set();
  if (sameDistrict) {
    for (const [cropKey, crop] of visibleEntries) {
      const prev = prevCropAcres.get(`${district.id}:${cropKey}`);
      if (
        prev &&
        (prev.apiAcres !== crop.apiAcres || prev.voiceAcres !== crop.voiceAcres)
      ) {
        changedKeys.add(cropKey);
      }
    }
  }
  lastRenderedDistrictForFlash = district.id;
  for (const [cropKey, crop] of visibleEntries) {
    prevCropAcres.set(`${district.id}:${cropKey}`, {
      apiAcres: crop.apiAcres,
      voiceAcres: crop.voiceAcres
    });
  }

  els.cropCardsGrid.innerHTML = "";

  for (const [cropKey, crop] of visibleEntries) {
    const { apiAcres, voiceAcres, safeLimit, totalAcres, pct, status } =
      computeSaturation(crop);

    const statusBadgeClasses =
      status === "GLUT RISK"
        ? "bg-red-100 text-red-800 border-red-200"
        : status === "WATCH"
          ? "bg-amber-100 text-amber-800 border-amber-200"
          : "bg-emerald-100 text-emerald-800 border-emerald-200";

    const solidBarColor =
      status === "GLUT RISK"
        ? "bg-red-600"
        : status === "WATCH"
          ? "bg-teal-700"
          : "bg-emerald-600";

    const pctTextColor =
      status === "GLUT RISK"
        ? "text-red-700"
        : status === "WATCH"
          ? "text-amber-700"
          : "text-emerald-700";

    const verifiedWidth = Math.min(100, (apiAcres / safeLimit) * 100);
    const voiceWidth = Math.min(
      Math.max(0, 100 - verifiedWidth),
      (voiceAcres / safeLimit) * 100
    );

    const modalPrice = Number(crop.markets?.modalPrice || 0);
    const localYard = crop.markets?.localYard || district.name;
    let mspHtml = `<span class="text-[11px] text-slate-400">No Govt MSP</span>`;
    if (crop.msp) {
      const diff = modalPrice - Number(crop.msp);
      const diffBadge =
        diff >= 0
          ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">+₹${diff.toLocaleString("en-IN")} vs MSP</span>`
          : `<span class="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-medium">-₹${Math.abs(diff).toLocaleString("en-IN")} vs MSP</span>`;
      mspHtml = `<div class="flex items-center gap-1.5 text-[11px] tabular-nums"><span class="text-slate-500">CACP MSP ₹${Number(crop.msp).toLocaleString("en-IN")}</span>${diffBadge}</div>`;
    }

    const sourceTag = crop.markets?.isOffSeasonRef
      ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">Ref / Off-Season</span>`
      : crop.markets?.priceSource === "District APMC"
        ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">District APMC</span>`
        : crop.markets?.priceSource === "AP State APMC"
          ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">AP State APMC</span>`
          : "";

    const soilFit = getCropSoilFit(district, cropKey);
    const soilFitTag = soilFit.isPrimary
      ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">${soilFit.label}</span>`
      : `<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-50 text-slate-500 border border-slate-200">${soilFit.label}</span>`;

    const card = document.createElement("article");
    card.dataset.cropKey = cropKey;
    card.className =
      "bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm flex flex-col justify-between transition-colors";
    if (changedKeys.has(cropKey)) {
      card.classList.add("flash-update");
    }

    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-1.5">
              <h3 class="text-sm font-bold text-slate-900">${crop.name}</h3>
              <span class="text-xs text-slate-500 font-medium">${crop.nameTe || ""}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1 mt-1">
              ${
                crop.priceSpike
                  ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">↑ Supply Pressure</span>`
                  : `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">MoA APY Baseline</span>`
              }
              ${soilFitTag}
              ${sourceTag}
            </div>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${statusBadgeClasses}">
            ${status}
          </span>
        </div>

        <div class="mt-2.5 flex items-baseline justify-between">
          <div class="text-2xl font-extrabold tracking-tight tabular-nums ${pctTextColor}">
            ${pct}%
          </div>
          <div class="text-xs font-medium text-slate-600 tabular-nums">
            <span class="font-bold text-slate-900">${totalAcres}</span> / ${safeLimit} ac limit
          </div>
        </div>

        <div class="mt-1.5 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex border border-slate-200/70" title="Solid: APY + Verified ${apiAcres} ac | Striped: Voice Intent ${voiceAcres} ac">
          <div class="h-full ${solidBarColor} transition-all duration-300" style="width: ${verifiedWidth.toFixed(1)}%"></div>
          <div class="h-full striped-intent transition-all duration-300" style="width: ${voiceWidth.toFixed(1)}%"></div>
        </div>

        <div class="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>APY + Verified: <strong class="text-slate-700">${apiAcres} ac</strong></span>
          <span>Voice Intent: <strong class="text-amber-700">${voiceAcres} ac</strong></span>
        </div>
      </div>

      <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
        <div class="text-xs font-semibold text-slate-800 tabular-nums">
          ₹${modalPrice.toLocaleString("en-IN")}<span class="text-[10px] font-normal text-slate-500">/qtl (${localYard})</span>
        </div>
        ${mspHtml}
      </div>
    `;
    els.cropCardsGrid.appendChild(card);
  }
}

function computeDistrictRisk(district, state) {
  const { entries } = getDistrictCropEntries(district.id, state);
  const enriched = entries.map(([, c]) => c);
  const maxPct = enriched.reduce((m, c) => Math.max(m, c.pct), 0);
  const avgPct = enriched.length
    ? Math.round(enriched.reduce((s, c) => s + c.pct, 0) / enriched.length)
    : 0;

  let status = "SAFE";
  if (maxPct > 100) status = "GLUT RISK";
  else if (maxPct >= 80) status = "WATCH";

  return { enriched, maxPct, avgPct, status };
}

function renderRegionPills() {
  if (!els.regionFilterPills) return;
  els.regionFilterPills.innerHTML = "";
  for (const region of AP_REGIONS) {
    const active = selectedRegionFilter === region;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = region === "All" ? "All 26 Districts" : region;
    btn.className = active
      ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-700 text-white shadow-sm transition"
      : "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition";
    btn.addEventListener("click", () => {
      selectedRegionFilter = region;
      renderRegionPills();
      const currentDist = AP_DISTRICTS[selectedDistrictId];
      if (region !== "All" && currentDist?.region !== region) {
        const nextDistrictId = REGION_DEFAULT_DISTRICT[region] || "eluru";
        selectDistrict(nextDistrictId, { silentWeather: false });
      } else {
        renderApDistrictMap(latestState);
      }
    });
    els.regionFilterPills.appendChild(btn);
  }
}

function renderApDistrictMap(state) {
  if (!els.apDistrictSvg) return;
  const svgNS = "http://www.w3.org/2000/svg";
  els.apDistrictSvg.innerHTML = "";

  const sea = document.createElementNS(svgNS, "path");
  sea.setAttribute(
    "d",
    "M 495,0 L 510,0 L 510,430 L 200,430 L 235,340 L 270,225 L 365,150 L 470,60 Z"
  );
  sea.setAttribute("fill", "#e0f2fe");
  els.apDistrictSvg.appendChild(sea);

  const seaLabel = document.createElementNS(svgNS, "text");
  seaLabel.setAttribute("x", "395");
  seaLabel.setAttribute("y", "290");
  seaLabel.setAttribute("fill", "#0369a1");
  seaLabel.setAttribute("opacity", "0.45");
  seaLabel.setAttribute("font-size", "12");
  seaLabel.setAttribute("font-weight", "700");
  seaLabel.setAttribute("letter-spacing", "3");
  seaLabel.setAttribute("transform", "rotate(-45 395 290)");
  seaLabel.textContent = "BAY OF BENGAL";
  els.apDistrictSvg.appendChild(seaLabel);

  for (const district of Object.values(AP_DISTRICTS)) {
    const { maxPct, status } = computeDistrictRisk(district, state);
    const inRegion =
      selectedRegionFilter === "All" || district.region === selectedRegionFilter;
    const isSelected = district.id === selectedDistrictId;

    const fillMap = {
      SAFE: isSelected ? "#059669" : "#6ee7b7",
      WATCH: isSelected ? "#d97706" : "#fcd34d",
      "GLUT RISK": isSelected ? "#dc2626" : "#fca5a5"
    };
    const textFill = isSelected ? "#ffffff" : "#0f172a";

    const g = document.createElementNS(svgNS, "g");
    g.setAttribute("data-district-id", district.id);
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute(
      "aria-label",
      `${district.name} district (${status}, ${maxPct}% peak saturation)`
    );
    g.style.cursor = "pointer";
    g.style.opacity = inRegion ? "1" : "0.24";

    const poly = document.createElementNS(svgNS, "polygon");
    poly.setAttribute("points", district.points);
    poly.setAttribute("fill", fillMap[status] || "#a7f3d0");
    poly.setAttribute("stroke", isSelected ? "#0f172a" : "#ffffff");
    poly.setAttribute("stroke-width", isSelected ? "2.6" : "1.4");
    poly.setAttribute("stroke-linejoin", "round");

    const title = document.createElementNS(svgNS, "title");
    title.textContent = `${district.name} (${district.region}) — ${status} • Peak ${maxPct}%`;
    g.appendChild(title);
    g.appendChild(poly);

    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", String(district.cx));
    label.setAttribute("y", String(district.cy + 3));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("font-size", isSelected ? "10" : "8.5");
    label.setAttribute("font-weight", isSelected ? "800" : "700");
    label.setAttribute("fill", textFill);
    label.style.pointerEvents = "none";
    label.textContent = district.short;
    g.appendChild(label);

    const handleSelect = () => selectDistrict(district.id, { silentWeather: false });
    g.addEventListener("click", handleSelect);
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleSelect();
      }
    });

    els.apDistrictSvg.appendChild(g);
  }
}

function renderDistrictDetail(districtId, state) {
  const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
  const { enriched, maxPct, avgPct, status } = computeDistrictRisk(district, state);

  els.detailDistrictName.textContent = `${district.name} District`;
  els.detailRegionBadge.textContent = district.region;
  if (els.detailSoilBadge) {
    els.detailSoilBadge.textContent = district.soilType || "Red Sandy Loam (Chalka)";
  }
  if (els.detailZoneBadge) {
    els.detailZoneBadge.textContent =
      district.soilMeta?.agroClimaticZone || "Andhra Pradesh NARP Zone";
  }
  els.detailBelt.textContent = `${district.belt}${
    district.soilMeta?.irrigationSource ? ` • ${district.soilMeta.irrigationSource}` : ""
  }`;
  els.detailCoords.textContent = `Coordinates: ${district.lat.toFixed(2)}°N, ${district.lon.toFixed(2)}°E`;

  const isCallerMatch =
    Boolean(state?.liveCall?.active) &&
    state?.liveCall?.selectedDistrict === district.id;
  if (isCallerMatch) {
    els.detailCallerPill.classList.remove("hidden");
  } else {
    els.detailCallerPill.classList.add("hidden");
  }

  const badgeMap = {
    SAFE: "bg-emerald-100 text-emerald-800 border-emerald-200",
    WATCH: "bg-amber-100 text-amber-800 border-amber-200",
    "GLUT RISK": "bg-red-100 text-red-800 border-red-200"
  };
  els.detailRiskBadge.className = `px-2.5 py-0.5 rounded-full text-xs font-bold border ${
    badgeMap[status] || badgeMap.SAFE
  }`;
  els.detailRiskBadge.textContent = status;

  const highDemandCrops = enriched
    .filter((c) => c.demand === "HIGH DEMAND")
    .map((c) => c.name);
  const glutCrops = enriched
    .filter((c) => c.demand === "GLUT RISK" || c.pct > 100)
    .map((c) => c.name);

  let summaryText = `MoA APY average saturation ${avgPct}% (peak ${maxPct}%) across ${enriched.length} major crops.`;
  if (glutCrops.length) {
    summaryText += ` High oversupply alert on ${glutCrops.join(", ")}.`;
  }
  if (highDemandCrops.length) {
    summaryText += ` Strongest demand opportunities: ${highDemandCrops.join(", ")}.`;
  }
  els.detailSummary.textContent = summaryText;

  const anyLiveGov = enriched.some((c) => c.markets?.priceSource === "District APMC" || c.markets?.priceSource === "AP State APMC");
  els.detailMarketSource.textContent = anyLiveGov
    ? "Live Gov API (District-Prioritized)"
    : state?.marketMeta?.sourceLabel || "MoA APY + Cached AP Mandi";

  els.detailCropsList.innerHTML = enriched
    .map((c) => {
      const apiW = Math.min(100, (c.apiAcres / c.safeLimit) * 100);
      const voiceW = Math.min(
        Math.max(0, 100 - apiW),
        (c.voiceAcres / c.safeLimit) * 100
      );
      const barColor =
        c.pct > 100 ? "bg-red-600" : c.pct >= 80 ? "bg-teal-700" : "bg-emerald-600";
      const demandBadge =
        c.demand === "GLUT RISK"
          ? "bg-red-100 text-red-800 border-red-200"
          : c.demand === "HIGH DEMAND"
            ? "bg-emerald-100 text-emerald-800 border-emerald-200"
            : "bg-sky-100 text-sky-800 border-sky-200";

      const priceBadge = c.markets?.isOffSeasonRef
        ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">Ref / Off-Season</span>`
        : c.markets?.priceSource === "District APMC"
          ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">District APMC</span>`
          : c.markets?.priceSource === "AP State APMC"
            ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">AP State APMC</span>`
            : "";

      const soilFit = getCropSoilFit(district, c.cropKey);
      const soilBadge = soilFit.isPrimary
        ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">${soilFit.label}</span>`
        : `<span class="px-1.5 py-0.5 rounded text-[9px] font-medium bg-slate-100 text-slate-500 border border-slate-200">${soilFit.label}</span>`;

      return `
        <div class="rounded-lg border border-slate-200 p-2.5 bg-slate-50/60">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-bold text-slate-900">${c.name}</span>
              <span class="text-[11px] text-slate-500">${c.nameTe || ""}</span>
              ${soilBadge}
              ${priceBadge}
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${demandBadge}">
              ${c.demand}
            </span>
          </div>
          <div class="mt-1.5 flex items-center gap-2">
            <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden flex">
              <div class="h-full ${barColor} transition-all duration-300" style="width: ${apiW.toFixed(1)}%"></div>
              <div class="h-full striped-intent transition-all duration-300" style="width: ${voiceW.toFixed(1)}%"></div>
            </div>
            <span class="text-[11px] font-bold text-slate-800 tabular-nums shrink-0">${c.totalAcres}/${c.safeLimit} ac (${c.pct}%)</span>
          </div>
          <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
            <span class="text-slate-600">Local (${c.markets.localYard}): <strong class="text-slate-900">₹${Number(c.markets.modalPrice || 0).toLocaleString("en-IN")}</strong>/qtl</span>
            <span class="text-emerald-800">Best (${c.markets.bestYard}): <strong>₹${Number(c.markets.bestPrice || 0).toLocaleString("en-IN")}</strong>/qtl</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function populateOfficerDropdowns(districtId = selectedDistrictId) {
  const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
  if (dropdownDistrictRendered === district.id) return;

  const villages = district.villages || [district.name];
  els.officerVillage.innerHTML = villages
    .map((v) => `<option value="${v}">${v}</option>`)
    .join("");

  els.officerCrop.innerHTML = (district.crops || [])
    .map((c) => {
      const ck = c.cropKey || normalizeCropKey(c.name);
      return `<option value="${ck}">${c.name}</option>`;
    })
    .join("");

  dropdownDistrictRendered = district.id;
}

function selectDistrict(districtId, { silentWeather = false } = {}) {
  if (!AP_DISTRICTS[districtId]) return;
  selectedDistrictId = districtId;
  const district = AP_DISTRICTS[selectedDistrictId];
  const { cropsMap } = getDistrictCropEntries(selectedDistrictId, latestState);
  renderCropCards(latestState, selectedDistrictId);
  renderApDistrictMap(latestState);
  renderDistrictDetail(selectedDistrictId, latestState);
  chartManager.update(cropsMap);
  renderSaferCrops(latestState, selectedDistrictId);
  populateOfficerDropdowns(selectedDistrictId);
  renderMarketTable(latestState, selectedDistrictId);
  renderSoil({
    ...(latestState?.soil || {}),
    district: district.name,
    soilType: district.soilType,
    ...(district.soilMeta || {}),
    soilPropsSource: "District Soil Baseline"
  });
  if (db) {
    db.writePath("/selectedDistrict", district.id).catch(() => {});
  }
  syncLiveWeatherAndSoil({ silent: silentWeather, districtId: selectedDistrictId });
}

function renderWeather(weather) {
  if (!weather) return;
  const districtLabel =
    weather.district || AP_DISTRICTS[selectedDistrictId]?.name || "Eluru";
  const status = weather.sprayStatus || "GO";
  const badgeMap = {
    GO: "bg-emerald-100 text-emerald-800 border-emerald-300",
    CAUTION: "bg-amber-100 text-amber-800 border-amber-300",
    AVOID: "bg-red-100 text-red-800 border-red-300"
  };

  els.weatherBadge.className = `px-2.5 py-0.5 rounded-full text-xs font-bold border ${
    badgeMap[status] || badgeMap.GO
  }`;
  els.weatherBadge.textContent = status;
  els.weatherTemp.textContent = `${weather.tempC ?? "--"}°C`;
  els.weatherWind.textContent = `${weather.windKmh ?? "--"} km/h`;
  els.weatherRain.textContent = `${weather.rainProb24h ?? "--"}%`;
  els.weatherHumidity.textContent = `${weather.humidityPct ?? "--"}%`;
  els.weatherAdvisory.textContent = weather.advisoryEn || "";
  els.weatherUpdated.textContent =
    weather.updatedAt && weather.updatedAt.includes(districtLabel)
      ? weather.updatedAt
      : `${districtLabel} • ${weather.updatedAt || "Live Open-Meteo"}`;
}

function renderSoil(soil) {
  if (!soil) return;
  const district = AP_DISTRICTS[selectedDistrictId] || AP_DISTRICTS.eluru;
  const districtLabel = soil.district || district.name || "Eluru";
  const status = soil.irrigationStatus || "LIGHT_WATER";
  const badgeMap = {
    IRRIGATE: "bg-orange-100 text-orange-800 border-orange-300",
    LIGHT_WATER: "bg-sky-100 text-sky-800 border-sky-300",
    SKIP_IRRIGATION: "bg-emerald-100 text-emerald-800 border-emerald-300"
  };
  const labelMap = {
    IRRIGATE: "IRRIGATE",
    LIGHT_WATER: "LIGHT WATER",
    SKIP_IRRIGATION: "SKIP"
  };

  els.soilBadge.className = `px-2.5 py-0.5 rounded-full text-xs font-bold border ${
    badgeMap[status] || badgeMap.LIGHT_WATER
  }`;
  els.soilBadge.textContent = labelMap[status] || status;

  const meta = district.soilMeta || {};
  const soilTypeVal = soil.soilType || district.soilType || "Red Sandy Loam (Chalka)";
  const zoneVal = soil.agroClimaticZone || meta.agroClimaticZone || "AP NARP Zone";
  const phVal = soil.ph ?? meta.ph;
  const sandPct = soil.sandPct ?? meta.sandPct;
  const clayPct = soil.clayPct ?? meta.clayPct;
  const socVal = soil.soc ?? meta.soc;
  const retentionVal = soil.waterRetention || meta.waterRetention || "Medium";

  if (els.soilTypeBadge) els.soilTypeBadge.textContent = soilTypeVal;
  if (els.soilZoneBadge) els.soilZoneBadge.textContent = zoneVal;
  if (els.soilPh) els.soilPh.textContent = phVal !== undefined ? `${phVal}` : meta.phRange || "--";
  if (els.soilTexture) {
    els.soilTexture.textContent =
      sandPct !== undefined && clayPct !== undefined ? `${sandPct}% / ${clayPct}%` : "--";
  }
  if (els.soilSoc) els.soilSoc.textContent = socVal !== undefined ? `${socVal} g/kg` : "--";
  if (els.soilRetention) els.soilRetention.textContent = retentionVal;

  els.soilSurface.textContent = `${soil.surfaceMoisturePct ?? "--"}%`;
  els.soilRoot.textContent = `${soil.rootMoisturePct ?? "--"}%`;
  els.soilTemp.textContent = `${soil.soilTempC ?? "--"}°C`;
  els.soilEt0.textContent = `${soil.et0Mm ?? "--"} mm`;
  els.soilAdvisory.textContent = soil.irrigationEn || "";
  const propsTag = soil.soilPropsSource ? ` • ${soil.soilPropsSource}` : "";
  els.soilUpdated.textContent =
    soil.updatedAt && soil.updatedAt.includes(districtLabel)
      ? `${soil.updatedAt}${propsTag}`
      : `${districtLabel} • ${soil.updatedAt || "Live Open-Meteo Soil"}${propsTag}`;
}

function renderSaferCrops(state, districtId = selectedDistrictId) {
  const { district, entries } = getDistrictCropEntries(districtId, state);
  const ranked = entries
    .map(([id, crop]) => {
      const sat = computeSaturation(crop);
      const soilFit = getCropSoilFit(district, id);
      const score = sat.pct - (soilFit.isPrimary ? 15 : 0);
      return { id, crop, soilFit, score, ...sat };
    })
    .sort((a, b) => a.score - b.score || a.pct - b.pct);

  const topTwo = ranked.slice(0, 2);
  els.saferCropsList.innerHTML = topTwo
    .map((item, idx) => {
      const headroom = Math.max(0, item.safeLimit - item.totalAcres);
      return `
        <div class="flex items-center justify-between px-2.5 py-2 rounded-lg bg-emerald-50/80 border border-emerald-200/80">
          <div class="flex items-center gap-2">
            <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center">${idx + 1}</span>
            <div>
              <div class="text-xs font-bold text-slate-900">${item.crop.name} <span class="text-slate-500 font-normal">${item.crop.nameTe || ""}</span></div>
              <div class="text-[11px] text-emerald-800 tabular-nums">${headroom} ac headroom • <span class="font-semibold text-amber-800">${item.soilFit.label}</span></div>
            </div>
          </div>
          <span class="text-sm font-extrabold text-emerald-700 tabular-nums">${item.pct}%</span>
        </div>
      `;
    })
    .join("");
}

function renderMarketSourceBadge(marketMeta) {
  if (!els.marketSourceBadge) return;
  const isLive = marketMeta?.sourceKind === "live";
  els.marketSourceBadge.textContent = isLive
    ? "Live Gov API"
    : "Cached AP Mandi Feed";
  els.marketSourceBadge.className = isLive
    ? "px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"
    : "px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200";
}

function renderMarketTable(state, districtId = selectedDistrictId) {
  const { district, entries } = getDistrictCropEntries(districtId, state);
  const activeCropEditKey =
    document.activeElement?.dataset?.marketCropKey || null;
  const activeCursorPos =
    activeCropEditKey && typeof document.activeElement.selectionStart === "number"
      ? document.activeElement.selectionStart
      : null;

  els.marketTableBody.innerHTML = "";

  for (const [cropKey, crop] of entries) {
    const m = crop.markets || {};
    const modalPrice = Number(m.modalPrice || 0);
    const bestPrice = Number(m.bestPrice || 0);
    const trend = Number(m.arrivalTrendPct || 0);
    const trendBadge =
      trend >= 15
        ? `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">+${trend}% Surge</span>`
        : trend < 0
          ? `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">${trend}% Tight</span>`
          : `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700">+${trend}% Stable</span>`;

    let mspGapHtml = `<span class="text-xs text-slate-400">No Govt MSP</span>`;
    if (crop.msp) {
      const gap = modalPrice - Number(crop.msp);
      mspGapHtml =
        gap >= 0
          ? `<span class="text-xs font-semibold text-emerald-700 tabular-nums">+₹${gap.toLocaleString("en-IN")} above ₹${Number(crop.msp).toLocaleString("en-IN")}</span>`
          : `<span class="text-xs font-semibold text-red-700 tabular-nums">-₹${Math.abs(gap).toLocaleString("en-IN")} below ₹${Number(crop.msp).toLocaleString("en-IN")}</span>`;
    }

    const arrivalBadge = m.isOffSeasonRef
      ? `<span class="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">Ref / Off-Season</span>`
      : `<div class="text-[10px] text-slate-400">${m.priceSource || m.arrivalDate}</div>`;

    const tr = document.createElement("tr");
    tr.className = "border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70";
    tr.innerHTML = `
      <td class="py-2 pr-3 font-semibold text-slate-900 whitespace-nowrap">
        <div>${crop.name} <span class="text-xs font-normal text-slate-400">${crop.nameTe || ""}</span></div>
        ${arrivalBadge}
      </td>
      <td class="py-2 px-3 whitespace-nowrap">
        <div class="inline-flex items-center gap-1.5">
          <span class="text-xs text-slate-500">${m.localYard || "Local"}: ₹</span>
          <input
            type="number"
            min="100"
            step="10"
            data-market-crop-key="${cropKey}"
            data-market-district-id="${district.id}"
            value="${modalPrice}"
            aria-label="${crop.name} modal mandi price"
            class="w-20 px-1.5 py-0.5 text-xs font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white tabular-nums"
          />
          <span class="text-[10px] text-slate-400">/qtl</span>
        </div>
      </td>
      <td class="py-2 px-3 text-xs text-slate-700 whitespace-nowrap tabular-nums">
        <span class="font-semibold">${m.bestYard || "-"}</span> • ₹${bestPrice.toLocaleString("en-IN")}/qtl
      </td>
      <td class="py-2 px-3 whitespace-nowrap tabular-nums">${trendBadge}</td>
      <td class="py-2 pl-3 whitespace-nowrap">${mspGapHtml}</td>
    `;
    els.marketTableBody.appendChild(tr);

    const inputEl = tr.querySelector("input[data-market-crop-key]");
    if (inputEl) {
      inputEl.addEventListener("change", async (e) => {
        const val = Math.max(0, Math.round(Number(e.target.value || 0)));
        if (!val || !db) return;
        await db.writePath(`/districtCrops/${district.id}/${cropKey}/markets`, {
          localYard: m.localYard || district.name,
          modalPrice: val,
          bestYard: m.bestYard || "Guntur",
          bestPrice: Math.max(val, Number(m.bestPrice || val)),
          isOffSeasonRef: false,
          priceSource: "Officer Override",
          arrivalDate: formatTimeNow()
        });
        showToast(
          `${district.name} ${crop.name} mandi rate updated to ₹${val.toLocaleString("en-IN")}/qtl`,
          "emerald"
        );
      });
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.target.blur();
        }
      });

      if (activeCropEditKey === cropKey) {
        inputEl.focus();
        if (activeCursorPos !== null) {
          try {
            inputEl.setSelectionRange(activeCursorPos, activeCursorPos);
          } catch {
            // ignore on numeric inputs
          }
        }
      }
    }
  }
}

function renderRecordsTable(rawRecords) {
  const recordsObj = normalizeIndexedMap(rawRecords);
  const rows = Object.entries(recordsObj)
    .filter(([, rec]) => rec && typeof rec === "object")
    .map(([key, rec]) => ({ key, ...rec }))
    .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));

  els.recordsCount.textContent = `${rows.length} entries`;
  els.recordsTableBody.innerHTML = "";

  if (!rows.length) {
    els.recordsTableBody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-xs text-slate-400">No sowing intent records yet.</td></tr>`;
    return;
  }

  for (const rec of rows) {
    const cropName = rec.cropName || rec.cropKey || "Crop";
    const districtLabel = rec.districtName
      ? `${rec.village || rec.districtName} (${rec.districtName})`
      : rec.village || "-";

    const sourceBadgeMap = {
      "Voice Call": "bg-amber-100 text-amber-800 border-amber-200",
      "API Sync": "bg-sky-100 text-sky-800 border-sky-200",
      Officer: "bg-teal-100 text-teal-800 border-teal-200"
    };
    const sourceCls =
      sourceBadgeMap[rec.source] || "bg-slate-100 text-slate-700 border-slate-200";

    const statusHtml = rec.verified
      ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Verified</span>`
      : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">Pending Verification</span>`;

    const actionHtml =
      rec.source === "Voice Call" && !rec.verified
        ? `<button type="button" data-verify-key="${rec.key}" class="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 transition">Verify</button>`
        : `<span class="text-[11px] text-slate-400">—</span>`;

    const tr = document.createElement("tr");
    tr.className = "border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70";
    tr.innerHTML = `
      <td class="py-2 pr-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">${rec.time || "-"}</td>
      <td class="py-2 px-3 text-xs font-medium text-slate-800 whitespace-nowrap">${districtLabel}</td>
      <td class="py-2 px-3 text-xs font-semibold text-slate-900 whitespace-nowrap">${cropName}</td>
      <td class="py-2 px-3 text-xs font-bold text-slate-900 whitespace-nowrap tabular-nums">${rec.acres} ac</td>
      <td class="py-2 px-3 whitespace-nowrap">
        <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold border ${sourceCls}">${rec.source || "Unknown"}</span>
      </td>
      <td class="py-2 px-3 whitespace-nowrap">${statusHtml}</td>
      <td class="py-2 pl-3 text-right whitespace-nowrap">${actionHtml}</td>
    `;
    els.recordsTableBody.appendChild(tr);
  }

  els.recordsTableBody.querySelectorAll("button[data-verify-key]").forEach((btn) => {
    btn.addEventListener("click", () => handleVerifyVoiceRecord(btn.dataset.verifyKey));
  });
}

async function handleVerifyVoiceRecord(recordKey) {
  if (!db) return;
  const recordsObj = normalizeIndexedMap(latestState?.records);
  const rec = recordsObj[recordKey];
  if (!rec || rec.verified) return;

  const acres = Number(rec.acres || 0);
  const districtId = rec.districtId || "eluru";
  const cropKey =
    rec.cropKey || normalizeCropKey(rec.cropName || "") || "tomato";
  const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
  const baseEntry = (district.crops || []).find(
    (c) => (c.cropKey || normalizeCropKey(c.name)) === cropKey
  );
  const baseApi = Number(baseEntry?.supplyAcres || 0);

  await db.runTransaction(`/districtCrops/${districtId}/${cropKey}`, (cur) => {
    const node = cur && typeof cur === "object" ? cur : {};
    const curApi = node.apiAcres !== undefined ? Number(node.apiAcres) : baseApi;
    const curVoice = Number(node.voiceAcres || 0);
    const transferable = Math.min(curVoice, acres);
    return {
      ...node,
      apiAcres: curApi + acres,
      voiceAcres: Math.max(0, curVoice - transferable)
    };
  });

  await db.updatePath(`/records/${recordKey}`, { verified: true });
  showToast(`Verified ${acres} acres in ${district.name}`, "emerald");
}

async function syncEcropApi() {
  if (!db) return;
  setButtonLoading(els.btnSyncEcrop, true, "Syncing Sandbox...");
  try {
    const [res] = await Promise.all([
      fetch("./data/ecrop-sync.json", { cache: "no-store" }),
      new Promise((r) => setTimeout(r, 600))
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const updates = Array.isArray(payload.updates) ? payload.updates : [];
    const nowTime = formatTimeNow();
    const baseTs = Date.now();

    for (let i = 0; i < updates.length; i++) {
      const item = updates[i];
      const districtId = item.districtId || "eluru";
      const cropKey = item.cropKey || normalizeCropKey(item.cropName);
      const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
      const baseEntry = (district.crops || []).find(
        (c) => (c.cropKey || normalizeCropKey(c.name)) === cropKey
      );
      const baseApi = Number(baseEntry?.supplyAcres || 0);

      await db.runTransaction(`/districtCrops/${districtId}/${cropKey}`, (cur) => {
        const node = cur && typeof cur === "object" ? cur : {};
        const curApi = node.apiAcres !== undefined ? Number(node.apiAcres) : baseApi;
        return {
          ...node,
          apiAcres: curApi + Number(item.deltaAcres || 0),
          voiceAcres: Number(node.voiceAcres || 0)
        };
      });

      await db.pushRecord("/records", {
        districtId,
        districtName: district.name,
        village: item.village,
        cropKey,
        cropName: item.cropName,
        acres: Number(item.deltaAcres),
        source: "API Sync",
        verified: true,
        time: nowTime,
        ts: baseTs + i
      });
    }

    showToast(
      `e-Crop Sandbox synced (${updates.length} district batches added)`,
      "emerald"
    );
  } catch (err) {
    showToast(`e-Crop Sandbox sync failed: ${err.message}`, "red");
  } finally {
    setButtonLoading(els.btnSyncEcrop, false);
  }
}

async function syncAgmarknetPrices() {
  setButtonLoading(els.btnSyncAgmarknet, true, "Syncing Mandi...");
  try {
    let govRecords = null;
    let govErrorReason = "";

    const apiKey = getDataGovApiKey();
    if (!apiKey || apiKey.includes("YOUR_")) {
      const proxyCtrl = new AbortController();
      const proxyTimer = setTimeout(() => proxyCtrl.abort(), 12000);
      try {
        const proxyRes = await fetch("/api/mandi", {
          signal: proxyCtrl.signal,
          cache: "no-store"
        });
        if (proxyRes.ok) {
          const proxyPayload = await proxyRes.json();
          if (Array.isArray(proxyPayload.records) && proxyPayload.records.length > 0) {
            govRecords = proxyPayload.records;
            liveGovRecords = proxyPayload.records;
          } else {
            govErrorReason = proxyPayload.reason || "DATA_GOV_API_KEY not configured";
          }
        } else {
          govErrorReason = "DATA_GOV_API_KEY not configured locally";
        }
      } catch {
        govErrorReason = "DATA_GOV_API_KEY not configured locally";
      } finally {
        clearTimeout(proxyTimer);
      }
    } else {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 14000);
      try {
        const apiUrl = `${DATA_GOV_RESOURCE_URL}?api-key=${encodeURIComponent(
          apiKey
        )}&format=json&limit=500&filters[state.keyword]=Andhra%20Pradesh`;
        const govRes = await fetch(apiUrl, {
          signal: controller.signal,
          cache: "no-store"
        });
        if (!govRes.ok) {
          throw new Error(`Gov API HTTP ${govRes.status}`);
        }
        const govPayload = await govRes.json();
        const apOnly = (govPayload.records || []).filter((r) =>
          String(r?.state || "andhra pradesh").toLowerCase().includes("andhra")
        );
        if (apOnly.length > 0) {
          govRecords = apOnly;
          liveGovRecords = apOnly;
        } else {
          govErrorReason = "Gov API returned 0 AP records";
        }
      } catch (err) {
        govErrorReason =
          err?.name === "AbortError"
            ? "Gov API 14s timeout"
            : err?.message || "Gov API unreachable";
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const district = AP_DISTRICTS[selectedDistrictId] || AP_DISTRICTS.eluru;
    let matchedDistrictCrops = 0;
    let offSeasonCount = 0;

    if (govRecords) {
      for (const entry of district.crops || []) {
        const cropKey = entry.cropKey || normalizeCropKey(entry.name);
        const match = matchGovMandiForCrop(govRecords, district, entry);
        if (match.matched) matchedDistrictCrops += 1;
        else offSeasonCount += 1;

        if (db) {
          await db.writePath(`/districtCrops/${district.id}/${cropKey}/markets`, {
            localYard: match.localYard,
            modalPrice: match.localPrice,
            bestYard: match.bestYard,
            bestPrice: match.bestPrice,
            isOffSeasonRef: match.isOffSeasonRef,
            priceSource: match.priceSource,
            arrivalDate: match.arrivalDate
          });
        }
      }
    }

    const isLive = Boolean(govRecords && matchedDistrictCrops > 0);
    if (db) {
      await db.writePath("/marketMeta", {
        sourceLabel: isLive ? "Live Gov API" : "Cached AP Mandi Feed",
        sourceKind: isLive ? "live" : "backup",
        matchedCount: matchedDistrictCrops,
        updatedAt: formatTimeNow()
      });
    }

    renderAll(latestState);

    if (isLive) {
      showToast(
        `Live Gov API (${district.name}): ${matchedDistrictCrops} matched, ${offSeasonCount} Ref / Off-Season`,
        "emerald"
      );
    } else {
      showToast(
        `Loaded Cached AP Mandi Feed (${govErrorReason || "fallback"})`,
        "amber"
      );
    }
  } catch (err) {
    showToast(`Agmarknet sync failed: ${err.message}`, "red");
  } finally {
    setButtonLoading(els.btnSyncAgmarknet, false);
  }
}

async function syncLiveWeatherAndSoil({ silent = false, districtId = selectedDistrictId } = {}) {
  const district = AP_DISTRICTS[districtId] || AP_DISTRICTS.eluru;
  if (!silent) {
    setButtonLoading(els.btnFetchWeather, true, "Fetching...");
  }
  try {
    const [weatherResult, soilResult] = await Promise.all([
      fetchLiveWeather(latestState?.weather || null, {
        lat: district.lat,
        lon: district.lon,
        districtName: district.name
      }),
      fetchLiveSoil(latestState?.soil || null, {
        lat: district.lat,
        lon: district.lon,
        districtName: district.name,
        soilType: district.soilType,
        soilMeta: district.soilMeta || {}
      })
    ]);

    if (weatherResult.weather) {
      renderWeather(weatherResult.weather);
    }
    if (soilResult.soil) {
      renderSoil(soilResult.soil);
    }

    if (db) {
      if (weatherResult.ok && weatherResult.weather) {
        db.writePath("/weather", weatherResult.weather).catch(() => {});
      }
      if (soilResult.soil) {
        db.writePath("/soil", soilResult.soil).catch(() => {});
      }
    }

    if (!silent) {
      if (weatherResult.ok && soilResult.ok) {
        showToast(
          `Open-Meteo (${district.name}): ${weatherResult.weather.tempC}°C (${weatherResult.weather.sprayStatus}) • Soil ${soilResult.soil.rootMoisturePct}%`,
          "emerald"
        );
      } else {
        showToast(
          `Open-Meteo (${district.name}) partial/offline; showing cached values`,
          "amber"
        );
      }
    }
  } finally {
    if (!silent) {
      setButtonLoading(els.btnFetchWeather, false);
    }
  }
}

const DASHBOARD_PUBLIC_KEYS = [
  "districtCrops",
  "selectedDistrict",
  "weather",
  "soil",
  "marketMeta",
  "records",
  "liveCall"
];

async function readDashboardState() {
  if (!db) return null;
  const entries = await Promise.all(
    DASHBOARD_PUBLIC_KEYS.map(async (key) => [key, await db.readOnce(`/${key}`)])
  );
  return Object.fromEntries(entries);
}

async function writeDashboardSeed(seedObj) {
  if (!db || !seedObj) return;
  await Promise.all(
    DASHBOARD_PUBLIC_KEYS.map((key) =>
      db.writePath(`/${key}`, seedObj[key] === undefined ? null : seedObj[key])
    )
  );
}

async function resetDemoData() {
  setButtonLoading(els.btnResetDemo, true, "Resetting...");
  try {
    const fresh = createSeedData();
    prevCropAcres.clear();
    liveGovRecords = [];
    selectedDistrictId = "eluru";
    selectedRegionFilter = "All";
    dropdownDistrictRendered = "";
    renderRegionPills();

    if (db) {
      await writeDashboardSeed(fresh);
    } else {
      renderAll(fresh);
    }

    await syncLiveWeatherAndSoil({ silent: true, districtId: selectedDistrictId });
    showToast("Demo data reset to clean MoA APY baseline", "slate");
  } finally {
    setButtonLoading(els.btnResetDemo, false);
  }
}

async function handleOfficerEntry(e) {
  e.preventDefault();
  if (!db) return;

  const district = AP_DISTRICTS[selectedDistrictId] || AP_DISTRICTS.eluru;
  const village = els.officerVillage.value || district.name;
  const cropKey = els.officerCrop.value;
  const source = els.officerSource?.value || "Voice Call";
  const acres = Math.round(Number(els.officerAcres.value || 0));

  if (!cropKey || !Number.isFinite(acres) || acres <= 0) {
    showToast("Enter valid acres (> 0)", "amber");
    return;
  }

  const baseEntry = (district.crops || []).find(
    (c) => (c.cropKey || normalizeCropKey(c.name)) === cropKey
  );
  const cropName = baseEntry?.name || cropKey;
  const baseApi = Number(baseEntry?.supplyAcres || 0);
  const isVerified = source === "Officer";

  await db.runTransaction(`/districtCrops/${district.id}/${cropKey}`, (cur) => {
    const node = cur && typeof cur === "object" ? cur : {};
    const curApi = node.apiAcres !== undefined ? Number(node.apiAcres) : baseApi;
    const curVoice = Number(node.voiceAcres || 0);
    return {
      ...node,
      apiAcres: isVerified ? curApi + acres : curApi,
      voiceAcres: isVerified ? curVoice : curVoice + acres
    };
  });

  await db.pushRecord("/records", {
    districtId: district.id,
    districtName: district.name,
    village,
    cropKey,
    cropName,
    acres,
    source,
    verified: isVerified,
    time: formatTimeNow(),
    ts: Date.now()
  });

  els.officerAcres.value = "";
  showToast(
    `Logged ${acres} ac ${cropName} (${source}) in ${district.name}`,
    "emerald"
  );
}

function renderAll(snapshot) {
  if (!snapshot) return;
  latestState = snapshot;
  const { cropsMap } = getDistrictCropEntries(selectedDistrictId, snapshot);
  renderLiveCall(snapshot.liveCall);
  renderCropCards(snapshot, selectedDistrictId);
  renderApDistrictMap(snapshot);
  renderDistrictDetail(selectedDistrictId, snapshot);
  chartManager.update(cropsMap);
  renderWeather(snapshot.weather);
  renderSoil(snapshot.soil);
  renderSaferCrops(snapshot, selectedDistrictId);
  populateOfficerDropdowns(selectedDistrictId);
  renderMarketSourceBadge(snapshot.marketMeta);
  renderMarketTable(snapshot, selectedDistrictId);
  renderRecordsTable(snapshot.records);
}

async function bootstrap() {
  chartManager = new CropSaturationChart(els.chartCanvas);
  renderRegionPills();

  const seed = createSeedData();
  renderAll(seed);

  els.dismissDemoBanner?.addEventListener("click", () => {
    els.demoBanner.classList.add("hidden");
  });
  els.btnSyncEcrop.addEventListener("click", syncEcropApi);
  els.btnSyncAgmarknet.addEventListener("click", syncAgmarknetPrices);
  els.btnFetchWeather.addEventListener("click", () =>
    syncLiveWeatherAndSoil({ silent: false, districtId: selectedDistrictId })
  );
  els.btnResetDemo.addEventListener("click", resetDemoData);
  els.officerForm.addEventListener("submit", handleOfficerEntry);

  syncLiveWeatherAndSoil({ silent: true, districtId: selectedDistrictId });

  try {
    db = await Promise.race([
      getDbClient(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Firebase SDK timeout")), 15000)
      )
    ]);

    if (isDemoMode) {
      els.demoBanner.classList.remove("hidden");
      els.syncModePill.textContent = "Local Demo Sync (Same-Browser Tabs)";
      els.syncModePill.className =
        "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200";
    } else {
      els.syncModePill.textContent = "Firebase RTDB Live";
      els.syncModePill.className =
        "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200";
    }

    const existing = await Promise.race([
      readDashboardState(),
      new Promise((resolve) => setTimeout(() => resolve(null), 5000))
    ]);

    if (!existing || (!existing.selectedDistrict && !existing.soil && !existing.weather)) {
      await writeDashboardSeed(seed);
    } else {
      const missingWrites = [];
      for (const key of DASHBOARD_PUBLIC_KEYS) {
        if (existing[key] === null || existing[key] === undefined) {
          if (key === "records") continue;
          missingWrites.push(db.writePath(`/${key}`, seed[key]));
        }
      }
      if (missingWrites.length > 0) {
        await Promise.all(missingWrites);
      }
    }

    const liveState = {
      ...seed,
      ...(existing || {})
    };
    let renderTimer = null;
    const scheduleRender = () => {
      if (renderTimer) return;
      renderTimer = setTimeout(() => {
        renderTimer = null;
        renderAll({ ...liveState });
      }, 16);
    };
    for (const key of DASHBOARD_PUBLIC_KEYS) {
      db.subscribe(`/${key}`, (val) => {
        liveState[key] = val === null && key === "districtCrops" ? {} : val;
        scheduleRender();
      });
    }
  } catch (err) {
    els.syncModePill.textContent = "Offline / Local Baseline";
    els.syncModePill.className =
      "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200";
  }
}

bootstrap();
