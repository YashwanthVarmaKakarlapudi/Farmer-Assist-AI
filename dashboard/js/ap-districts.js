// Complete 26-District Andhra Pradesh Map Geometry + MoA APY District Baselines + CACP 2026-27 Official MSPs

export const AP_REGIONS = [
  "All",
  "North Coastal",
  "Central & Godavari Delta",
  "South Coastal",
  "Rayalaseema"
];

// Official Cabinet-approved CACP 2026-27 Kharif Marketing Season MSP (INR/quintal)
export const OFFICIAL_CACP_MSP_2026_27 = {
  paddy: 2441,
  cotton: 8267,
  black_gram: 8200,
  groundnut: 7517,
  maize: 2410,
  red_gram: 8450
};

export function normalizeCropKey(name) {
  const s = String(name || "").trim().toLowerCase();
  if (!s) return "";
  if (s.includes("paddy") || s.includes("rice")) return "paddy";
  if (s.includes("tomato")) return "tomato";
  if (s.includes("chilli") || s.includes("chili")) return "chilli";
  if (s.includes("cotton")) return "cotton";
  if (s.includes("maize") || s.includes("corn")) return "maize";
  if (s.includes("groundnut") || s.includes("peanut")) return "groundnut";
  if (s.includes("bengal gram") || s.includes("chana")) return "bengal_gram";
  if (s.includes("black gram") || s.includes("urad")) return "black_gram";
  if (s.includes("red gram") || s.includes("tur") || s.includes("arhar")) return "red_gram";
  if (s.includes("oil palm")) return "oil_palm";
  if (s.includes("mango")) return "mango";
  if (s.includes("sugarcane")) return "sugarcane";
  if (s.includes("onion")) return "onion";
  if (s.includes("turmeric")) return "turmeric";
  if (s.includes("banana")) return "banana";
  if (s.includes("cashew")) return "cashew";
  if (s.includes("coconut")) return "coconut";
  if (s.includes("coffee") || s.includes("pepper")) return "coffee_pepper";
  if (s.includes("millet") || s.includes("ragi")) return "millets";
  if (s.includes("lemon") || s.includes("citrus")) return "lemon";
  if (s.includes("sesame")) return "sesame";
  if (s.includes("sweet orange")) return "sweet_orange";
  if (s.includes("tamarind")) return "tamarind";
  if (s.includes("tobacco")) return "tobacco";
  return s.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export const AP_SOIL_CLASSES = {
  red_sandy_loam: {
    soilType: "Red Sandy Loam (Chalka)",
    phRange: "6.2 – 7.2",
    ph: 6.7,
    sandPct: 58,
    clayPct: 18,
    siltPct: 24,
    soc: 6.8,
    texture: "58% Sand / 18% Clay / 24% Silt",
    waterRetention: "Medium",
    fitBadge: "Matches Red Loam"
  },
  black_cotton: {
    soilType: "Black Cotton Soil (Regur)",
    phRange: "7.4 – 8.3",
    ph: 7.8,
    sandPct: 24,
    clayPct: 48,
    siltPct: 28,
    soc: 7.4,
    texture: "24% Sand / 48% Clay / 28% Silt",
    waterRetention: "High",
    fitBadge: "Ideal for Black Soil"
  },
  deltaic_alluvial: {
    soilType: "Deltaic Alluvial",
    phRange: "6.5 – 7.6",
    ph: 7.1,
    sandPct: 32,
    clayPct: 34,
    siltPct: 34,
    soc: 9.2,
    texture: "32% Sand / 34% Clay / 34% Silt",
    waterRetention: "High",
    fitBadge: "Ideal for Alluvial"
  },
  coastal_sandy: {
    soilType: "Coastal Sandy & Alluvial",
    phRange: "6.4 – 7.5",
    ph: 6.9,
    sandPct: 62,
    clayPct: 16,
    siltPct: 22,
    soc: 5.9,
    texture: "62% Sand / 16% Clay / 22% Silt",
    waterRetention: "Low",
    fitBadge: "Suited to Coastal Sandy"
  },
  laterite_red_loam: {
    soilType: "Laterite & Red Loam",
    phRange: "5.4 – 6.5",
    ph: 6.0,
    sandPct: 48,
    clayPct: 26,
    siltPct: 26,
    soc: 10.4,
    texture: "48% Sand / 26% Clay / 26% Silt",
    waterRetention: "Medium",
    fitBadge: "Ideal for Laterite Loam"
  }
};

const DISTRICT_SOIL_OVERRIDES = {
  srikakulam: { cls: "coastal_sandy", agroClimaticZone: "North Coastal Zone (NARP)", irrigationSource: "Vamsadhara & Nagavali Canals", suitableCrops: ["paddy", "cashew", "black_gram"] },
  manyam: { cls: "red_sandy_loam", agroClimaticZone: "North Coastal Zone (NARP)", irrigationSource: "Nagavali & Jhanjhavathi Canals", suitableCrops: ["maize", "cotton", "paddy"] },
  vizianagaram: { cls: "red_sandy_loam", agroClimaticZone: "North Coastal Zone (NARP)", irrigationSource: "Thotapalli & Narayanapuram Canals", suitableCrops: ["mango", "maize", "paddy"] },
  visakhapatnam: { cls: "coastal_sandy", agroClimaticZone: "North Coastal Zone (NARP)", irrigationSource: "Raiwada & Tank Cascades", suitableCrops: ["paddy", "tomato", "banana"] },
  anakapalli: { cls: "laterite_red_loam", agroClimaticZone: "North Coastal Zone (NARP)", irrigationSource: "Tandava & Sarada Canals", suitableCrops: ["sugarcane", "paddy", "sesame"] },
  alluri: { cls: "laterite_red_loam", agroClimaticZone: "High Altitude & Tribal Zone (NARP)", irrigationSource: "Hill Streams & Rainfed", suitableCrops: ["millets", "coffee_pepper", "turmeric"] },
  kakinada: { cls: "deltaic_alluvial", agroClimaticZone: "Godavari Zone (NARP)", irrigationSource: "Godavari Delta & Yeleru Reservoir", suitableCrops: ["paddy", "coconut", "oil_palm"] },
  east_godavari: { cls: "deltaic_alluvial", agroClimaticZone: "Godavari Zone (NARP)", irrigationSource: "Godavari Eastern & Central Canals", suitableCrops: ["paddy", "banana", "black_gram"] },
  konaseema: { cls: "deltaic_alluvial", agroClimaticZone: "Godavari Zone (NARP)", irrigationSource: "Godavari Central Delta Canals", suitableCrops: ["paddy", "coconut", "banana"] },
  eluru: { cls: "red_sandy_loam", agroClimaticZone: "Krishna-Godavari Zone (NARP)", irrigationSource: "Chintalapudi Lift & Tube Wells", suitableCrops: ["oil_palm", "mango", "maize", "chilli", "tomato"] },
  west_godavari: { cls: "deltaic_alluvial", agroClimaticZone: "Godavari Zone (NARP)", irrigationSource: "Godavari Western Delta Canals", suitableCrops: ["paddy", "black_gram", "coconut"] },
  ntr: { cls: "red_sandy_loam", agroClimaticZone: "Krishna Zone (NARP)", irrigationSource: "Nagarjuna Sagar Left Canal & Borewells", suitableCrops: ["cotton", "maize", "tomato"] },
  krishna: { cls: "deltaic_alluvial", agroClimaticZone: "Krishna Zone (NARP)", irrigationSource: "Prakasam Barrage Krishna Delta Canals", suitableCrops: ["paddy", "black_gram", "maize"] },
  palnadu: { cls: "black_cotton", agroClimaticZone: "Krishna Zone (NARP)", irrigationSource: "Nagarjuna Sagar Right Canal", suitableCrops: ["cotton", "chilli", "red_gram"] },
  guntur: { cls: "black_cotton", agroClimaticZone: "Krishna Zone (NARP)", irrigationSource: "Krishna Western Delta & Nagarjuna Sagar", suitableCrops: ["chilli", "paddy", "turmeric"] },
  bapatla: { cls: "coastal_sandy", agroClimaticZone: "Krishna Zone (NARP)", irrigationSource: "Krishna Western Delta & Nizampatnam Canal", suitableCrops: ["paddy", "groundnut", "black_gram"] },
  prakasam: { cls: "black_cotton", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Nagarjuna Sagar & Gundlakamma", suitableCrops: ["bengal_gram", "tobacco", "paddy"] },
  nellore: { cls: "coastal_sandy", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Pennar Delta & Somasila Reservoir", suitableCrops: ["paddy", "lemon", "groundnut"] },
  tirupati: { cls: "red_sandy_loam", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Telugu Ganga & Tank Cascades", suitableCrops: ["groundnut", "mango", "paddy"] },
  kurnool: { cls: "black_cotton", agroClimaticZone: "Scarce Rainfall Zone (NARP)", irrigationSource: "Tungabhadra LLC & K.C. Canal", suitableCrops: ["cotton", "onion", "groundnut"] },
  nandyal: { cls: "black_cotton", agroClimaticZone: "Scarce Rainfall Zone (NARP)", irrigationSource: "Srisailam Right Branch & K.C. Canal", suitableCrops: ["bengal_gram", "paddy", "maize"] },
  anantapur: { cls: "red_sandy_loam", agroClimaticZone: "Scarce Rainfall Zone (NARP)", irrigationSource: "HLC Canal & Drip Borewells", suitableCrops: ["groundnut", "banana", "sweet_orange"] },
  kadapa: { cls: "black_cotton", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Galeru-Nagari & Pulivendula Branch Canal", suitableCrops: ["banana", "turmeric", "groundnut"] },
  sri_sathya_sai: { cls: "red_sandy_loam", agroClimaticZone: "Scarce Rainfall Zone (NARP)", irrigationSource: "HNSS Canal & Borewells", suitableCrops: ["groundnut", "maize", "tamarind"] },
  annamayya: { cls: "red_sandy_loam", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Minor Irrigation Tanks & Borewells", suitableCrops: ["tomato", "groundnut", "mango"] },
  chittoor: { cls: "red_sandy_loam", agroClimaticZone: "Southern Zone (NARP)", irrigationSource: "Tanks & Borewells", suitableCrops: ["mango", "tomato", "groundnut"] }
};

export const AP_DISTRICTS = {
  // === NORTH COASTAL (6) ===
  srikakulam: {
    id: "srikakulam",
    name: "Srikakulam",
    short: "SKL",
    region: "North Coastal",
    belt: "Srikakulam / Amadalavalasa / Palasa",
    villages: ["Amadalavalasa", "Palasa", "Srikakulam", "Etcherla"],
    lat: 18.30,
    lon: 83.90,
    points: "438,22 486,20 492,52 454,70 426,56",
    cx: 460,
    cy: 45,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 240, safeLimit: 420, demand: "BALANCED", localYard: "Amadalavalasa", localPrice: 2460, bestYard: "Srikakulam", bestPrice: 2540 },
      { cropKey: "cashew", name: "Cashew", nameTe: "జీడిమామిడి", supplyAcres: 120, safeLimit: 190, demand: "HIGH DEMAND", localYard: "Palasa", localPrice: 13800, bestYard: "Palasa", bestPrice: 14400 },
      { cropKey: "black_gram", name: "Black Gram (Urad)", nameTe: "మినుము", supplyAcres: 85, safeLimit: 170, demand: "HIGH DEMAND", localYard: "Srikakulam", localPrice: 7900, bestYard: "Vizianagaram", bestPrice: 8250 }
    ]
  },
  manyam: {
    id: "manyam",
    name: "Parvathipuram Manyam",
    short: "PMN",
    region: "North Coastal",
    belt: "Parvathipuram / Salur / Palakonda",
    villages: ["Parvathipuram", "Salur", "Palakonda", "Kurupam"],
    lat: 18.78,
    lon: 83.43,
    points: "388,24 438,22 426,56 392,68 372,46",
    cx: 404,
    cy: 44,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 185, safeLimit: 320, demand: "BALANCED", localYard: "Parvathipuram", localPrice: 2445, bestYard: "Vizianagaram", bestPrice: 2520 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 90, safeLimit: 180, demand: "HIGH DEMAND", localYard: "Salur", localPrice: 2210, bestYard: "Guntur", bestPrice: 2380 },
      { cropKey: "cotton", name: "Cotton", nameTe: "పత్తి", supplyAcres: 110, safeLimit: 190, demand: "BALANCED", localYard: "Parvathipuram", localPrice: 7850, bestYard: "Guntur", bestPrice: 8320 }
    ]
  },
  vizianagaram: {
    id: "vizianagaram",
    name: "Vizianagaram",
    short: "VZM",
    region: "North Coastal",
    belt: "Vizianagaram / Bobbili / Cheepurupalli",
    villages: ["Vizianagaram", "Bobbili", "Cheepurupalli", "Gajapathinagaram"],
    lat: 18.12,
    lon: 83.40,
    points: "392,68 426,56 454,70 434,98 394,92",
    cx: 419,
    cy: 78,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 210, safeLimit: 380, demand: "BALANCED", localYard: "Vizianagaram", localPrice: 2475, bestYard: "Tenali", bestPrice: 2560 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 135, safeLimit: 160, demand: "BALANCED", localYard: "Bobbili", localPrice: 2260, bestYard: "Vijayawada", bestPrice: 2390 },
      { cropKey: "mango", name: "Mango", nameTe: "మామిడి", supplyAcres: 115, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Vizianagaram", localPrice: 4100, bestYard: "Visakhapatnam", bestPrice: 4700 }
    ]
  },
  visakhapatnam: {
    id: "visakhapatnam",
    name: "Visakhapatnam",
    short: "VSP",
    region: "North Coastal",
    belt: "Visakhapatnam / Bheemunipatnam",
    villages: ["Bheemunipatnam", "Anandapuram", "Pendurthi", "Visakhapatnam"],
    lat: 17.69,
    lon: 83.22,
    points: "394,92 434,98 418,124 384,116",
    cx: 407,
    cy: 108,
    crops: [
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 155, safeLimit: 180, demand: "BALANCED", localYard: "Visakhapatnam", localPrice: 1920, bestYard: "Guntur", bestPrice: 2150 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 130, safeLimit: 260, demand: "HIGH DEMAND", localYard: "Bheemunipatnam", localPrice: 2490, bestYard: "Tenali", bestPrice: 2560 },
      { cropKey: "banana", name: "Banana", nameTe: "అరటి", supplyAcres: 95, safeLimit: 170, demand: "HIGH DEMAND", localYard: "Visakhapatnam", localPrice: 1750, bestYard: "Vijayawada", bestPrice: 2050 }
    ]
  },
  anakapalli: {
    id: "anakapalli",
    name: "Anakapalli",
    short: "AKP",
    region: "North Coastal",
    belt: "Anakapalli / Narsipatnam / Yelamanchili",
    villages: ["Anakapalli", "Narsipatnam", "Yelamanchili", "Chodavaram"],
    lat: 17.69,
    lon: 83.00,
    points: "352,102 394,92 384,116 392,138 350,138",
    cx: 371,
    cy: 120,
    crops: [
      { cropKey: "sugarcane", name: "Sugarcane", nameTe: "చెరకు", supplyAcres: 195, safeLimit: 240, demand: "BALANCED", localYard: "Anakapalli", localPrice: 3350, bestYard: "Anakapalli", bestPrice: 3520 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 160, safeLimit: 310, demand: "HIGH DEMAND", localYard: "Narsipatnam", localPrice: 2465, bestYard: "Tenali", bestPrice: 2560 },
      { cropKey: "sesame", name: "Sesame", nameTe: "నువ్వులు", supplyAcres: 65, safeLimit: 140, demand: "HIGH DEMAND", localYard: "Yelamanchili", localPrice: 11200, bestYard: "Guntur", bestPrice: 11850 }
    ]
  },
  alluri: {
    id: "alluri",
    name: "Alluri Sitharama Raju",
    short: "ASR",
    region: "North Coastal",
    belt: "Paderu / Araku Valley / Chintapalli",
    villages: ["Paderu", "Araku Valley", "Chintapalli", "Rampachodavaram"],
    lat: 18.08,
    lon: 82.66,
    points: "326,64 372,46 392,68 394,92 352,102 350,138 310,122 308,86",
    cx: 348,
    cy: 92,
    crops: [
      { cropKey: "millets", name: "Millets (Ragi)", nameTe: "రాగులు", supplyAcres: 95, safeLimit: 200, demand: "HIGH DEMAND", localYard: "Araku Valley", localPrice: 2385, bestYard: "Visakhapatnam", bestPrice: 2950 },
      { cropKey: "coffee_pepper", name: "Coffee / Pepper", nameTe: "కాఫీ / మిరియాలు", supplyAcres: 130, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Paderu", localPrice: 22500, bestYard: "Visakhapatnam", bestPrice: 24200 },
      { cropKey: "turmeric", name: "Turmeric", nameTe: "పసుపు", supplyAcres: 85, safeLimit: 160, demand: "BALANCED", localYard: "Chintapalli", localPrice: 12400, bestYard: "Guntur", bestPrice: 13400 }
    ]
  },

  // === CENTRAL & GODAVARI DELTA (9) ===
  kakinada: {
    id: "kakinada",
    name: "Kakinada",
    short: "KKD",
    region: "Central & Godavari Delta",
    belt: "Kakinada / Peddapuram / Tuni",
    villages: ["Kakinada", "Peddapuram", "Tuni", "Pithapuram"],
    lat: 16.99,
    lon: 82.25,
    points: "326,128 350,138 370,152 346,178 320,162",
    cx: 344,
    cy: 154,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 230, safeLimit: 390, demand: "BALANCED", localYard: "Kakinada", localPrice: 2550, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "coconut", name: "Coconut", nameTe: "కొబ్బరి", supplyAcres: 150, safeLimit: 250, demand: "HIGH DEMAND", localYard: "Tuni", localPrice: 3100, bestYard: "Vijayawada", bestPrice: 3450 },
      { cropKey: "oil_palm", name: "Oil Palm", nameTe: "ఆయిల్ పామ్", supplyAcres: 110, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Peddapuram", localPrice: 1340, bestYard: "Eluru", bestPrice: 1390 }
    ]
  },
  east_godavari: {
    id: "east_godavari",
    name: "East Godavari",
    short: "EGD",
    region: "Central & Godavari Delta",
    belt: "Rajahmundry / Kovvur / Nidadavole",
    villages: ["Rajahmundry", "Kovvur", "Nidadavole", "Rajanagaram"],
    lat: 17.00,
    lon: 81.78,
    points: "294,122 326,128 320,162 292,166 286,140",
    cx: 306,
    cy: 145,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 265, safeLimit: 400, demand: "BALANCED", localYard: "Rajahmundry", localPrice: 2520, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "banana", name: "Banana", nameTe: "అరటి", supplyAcres: 185, safeLimit: 210, demand: "BALANCED", localYard: "Kovvur", localPrice: 1820, bestYard: "Vijayawada", bestPrice: 2050 },
      { cropKey: "black_gram", name: "Black Gram (Urad)", nameTe: "మినుము", supplyAcres: 90, safeLimit: 180, demand: "HIGH DEMAND", localYard: "Rajahmundry", localPrice: 7950, bestYard: "Guntur", bestPrice: 8250 }
    ]
  },
  konaseema: {
    id: "konaseema",
    name: "Konaseema",
    short: "KNS",
    region: "Central & Godavari Delta",
    belt: "Amalapuram / Ramachandrapuram / Razole",
    villages: ["Amalapuram", "Ramachandrapuram", "Razole", "Ravulapalem"],
    lat: 16.58,
    lon: 82.00,
    points: "320,162 346,178 334,204 302,196 298,170",
    cx: 321,
    cy: 182,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 280, safeLimit: 380, demand: "BALANCED", localYard: "Ramachandrapuram", localPrice: 2441, bestYard: "Kakinada", bestPrice: 2550 },
      { cropKey: "coconut", name: "Coconut", nameTe: "కొబ్బరి", supplyAcres: 175, safeLimit: 240, demand: "HIGH DEMAND", localYard: "Amalapuram", localPrice: 3150, bestYard: "Hyderabad", bestPrice: 3550 },
      { cropKey: "banana", name: "Banana", nameTe: "అరటి", supplyAcres: 120, safeLimit: 190, demand: "HIGH DEMAND", localYard: "Razole", localPrice: 1780, bestYard: "Vijayawada", bestPrice: 2050 }
    ]
  },
  eluru: {
    id: "eluru",
    name: "Eluru",
    short: "ELR",
    region: "Central & Godavari Delta",
    belt: "Pothavarappadu / Agiripalli / Nuzvid Belt",
    villages: ["Pothavarappadu", "Agiripalli", "Nuzvid", "Eluru", "Pedavegi"],
    lat: 16.71,
    lon: 81.10,
    points: "256,134 294,122 286,140 292,166 270,180 248,162",
    cx: 272,
    cy: 152,
    crops: [
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 145, safeLimit: 200, demand: "BALANCED", localYard: "Vijayawada", localPrice: 1850, bestYard: "Guntur", bestPrice: 2150 },
      { cropKey: "chilli", name: "Chilli", nameTe: "మిరప", supplyAcres: 70, safeLimit: 250, demand: "HIGH DEMAND", localYard: "Nuzvid", localPrice: 13550, bestYard: "Guntur", bestPrice: 14200 },
      { cropKey: "cotton", name: "Cotton", nameTe: "పత్తి", supplyAcres: 195, safeLimit: 300, demand: "BALANCED", localYard: "Vijayawada", localPrice: 7950, bestYard: "Guntur", bestPrice: 8320 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 160, safeLimit: 400, demand: "HIGH DEMAND", localYard: "Nuzvid", localPrice: 2480, bestYard: "Tenali", bestPrice: 2560 },
      { cropKey: "oil_palm", name: "Oil Palm", nameTe: "ఆయిల్ పామ్", supplyAcres: 140, safeLimit: 260, demand: "HIGH DEMAND", localYard: "Eluru", localPrice: 1320, bestYard: "Pedavegi", bestPrice: 1390 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 95, safeLimit: 200, demand: "HIGH DEMAND", localYard: "Jangareddygudem", localPrice: 2240, bestYard: "Guntur", bestPrice: 2380 },
      { cropKey: "mango", name: "Mango (Banginapalli)", nameTe: "మామిడి", supplyAcres: 190, safeLimit: 310, demand: "BALANCED", localYard: "Nuzvid", localPrice: 4200, bestYard: "Vijayawada", bestPrice: 4850 }
    ]
  },
  west_godavari: {
    id: "west_godavari",
    name: "West Godavari",
    short: "WGD",
    region: "Central & Godavari Delta",
    belt: "Bhimavaram / Tadepalligudem / Tanuku",
    villages: ["Bhimavaram", "Tadepalligudem", "Tanuku", "Palakollu"],
    lat: 16.54,
    lon: 81.52,
    points: "270,180 292,166 298,170 302,196 274,206",
    cx: 286,
    cy: 186,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 310, safeLimit: 370, demand: "BALANCED", localYard: "Tadepalligudem", localPrice: 2510, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "black_gram", name: "Black Gram (Urad)", nameTe: "మినుము", supplyAcres: 85, safeLimit: 175, demand: "HIGH DEMAND", localYard: "Tanuku", localPrice: 7920, bestYard: "Guntur", bestPrice: 8250 },
      { cropKey: "coconut", name: "Coconut", nameTe: "కొబ్బరి", supplyAcres: 130, safeLimit: 220, demand: "HIGH DEMAND", localYard: "Bhimavaram", localPrice: 3080, bestYard: "Vijayawada", bestPrice: 3450 }
    ]
  },
  ntr: {
    id: "ntr",
    name: "NTR",
    short: "NTR",
    region: "Central & Godavari Delta",
    belt: "Vijayawada / Mylavaram / Nandigama",
    villages: ["Vijayawada", "Mylavaram", "Nandigama", "Jaggayyapeta"],
    lat: 16.51,
    lon: 80.65,
    points: "218,154 248,162 246,192 214,192 204,172",
    cx: 227,
    cy: 175,
    crops: [
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 165, safeLimit: 200, demand: "BALANCED", localYard: "Vijayawada", localPrice: 1850, bestYard: "Guntur", bestPrice: 2150 },
      { cropKey: "cotton", name: "Cotton", nameTe: "పత్తి", supplyAcres: 210, safeLimit: 300, demand: "BALANCED", localYard: "Mylavaram", localPrice: 7950, bestYard: "Guntur", bestPrice: 8320 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 85, safeLimit: 190, demand: "HIGH DEMAND", localYard: "Vijayawada", localPrice: 2240, bestYard: "Guntur", bestPrice: 2380 }
    ]
  },
  krishna: {
    id: "krishna",
    name: "Krishna",
    short: "KRS",
    region: "Central & Godavari Delta",
    belt: "Machilipatnam / Gudivada / Gannavaram",
    villages: ["Mustabada", "Gannavaram", "Gudivada", "Machilipatnam"],
    lat: 16.19,
    lon: 81.14,
    points: "248,162 270,180 274,206 254,224 238,204 246,192",
    cx: 256,
    cy: 196,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 250, safeLimit: 390, demand: "BALANCED", localYard: "Gudivada", localPrice: 2495, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "black_gram", name: "Black Gram (Urad)", nameTe: "మినుము", supplyAcres: 90, safeLimit: 185, demand: "HIGH DEMAND", localYard: "Machilipatnam", localPrice: 7850, bestYard: "Guntur", bestPrice: 8250 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 75, safeLimit: 180, demand: "HIGH DEMAND", localYard: "Gannavaram", localPrice: 2230, bestYard: "Guntur", bestPrice: 2380 }
    ]
  },
  palnadu: {
    id: "palnadu",
    name: "Palnadu",
    short: "PLN",
    region: "Central & Godavari Delta",
    belt: "Narasaraopet / Krosuru / Piduguralla",
    villages: ["Narasaraopet", "Krosuru", "Piduguralla", "Chilakaluripet"],
    lat: 16.24,
    lon: 80.05,
    points: "168,180 204,172 214,192 204,222 174,218 162,198",
    cx: 189,
    cy: 198,
    crops: [
      { cropKey: "cotton", name: "Cotton", nameTe: "పత్తి", supplyAcres: 245, safeLimit: 280, demand: "BALANCED", localYard: "Krosuru", localPrice: 8000, bestYard: "Narasaraopet", bestPrice: 9000 },
      { cropKey: "chilli", name: "Chilli", nameTe: "మిరప", supplyAcres: 175, safeLimit: 240, demand: "HIGH DEMAND", localYard: "Piduguralla", localPrice: 13900, bestYard: "Guntur", bestPrice: 14650 },
      { cropKey: "red_gram", name: "Red Gram (Tur)", nameTe: "కంది", supplyAcres: 110, safeLimit: 230, demand: "HIGH DEMAND", localYard: "Narasaraopet", localPrice: 9000, bestYard: "Guntur", bestPrice: 9250 }
    ]
  },
  guntur: {
    id: "guntur",
    name: "Guntur",
    short: "GNT",
    region: "Central & Godavari Delta",
    belt: "Guntur / Tenali / Duggirala",
    villages: ["Guntur", "Tenali", "Duggirala", "Mangalagiri"],
    lat: 16.31,
    lon: 80.44,
    points: "214,192 246,192 238,204 234,226 204,222",
    cx: 224,
    cy: 208,
    crops: [
      { cropKey: "chilli", name: "Chilli", nameTe: "మిరప", supplyAcres: 130, safeLimit: 260, demand: "HIGH DEMAND", localYard: "Guntur", localPrice: 14200, bestYard: "Guntur", bestPrice: 14650 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 195, safeLimit: 360, demand: "BALANCED", localYard: "Tenali", localPrice: 2560, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "turmeric", name: "Turmeric", nameTe: "పసుపు", supplyAcres: 95, safeLimit: 185, demand: "HIGH DEMAND", localYard: "Duggirala", localPrice: 12800, bestYard: "Guntur", bestPrice: 13400 }
    ]
  },

  // === SOUTH COASTAL (4) ===
  bapatla: {
    id: "bapatla",
    name: "Bapatla",
    short: "BPT",
    region: "South Coastal",
    belt: "Bapatla / Chirala / Repalle",
    villages: ["Bapatla", "Chirala", "Repalle", "Addanki"],
    lat: 15.90,
    lon: 80.47,
    points: "204,222 234,226 254,224 238,256 208,248",
    cx: 226,
    cy: 238,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 235, safeLimit: 340, demand: "BALANCED", localYard: "Repalle", localPrice: 2500, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 115, safeLimit: 200, demand: "HIGH DEMAND", localYard: "Chirala", localPrice: 7450, bestYard: "Guntur", bestPrice: 7850 },
      { cropKey: "black_gram", name: "Black Gram (Urad)", nameTe: "మినుము", supplyAcres: 80, safeLimit: 170, demand: "HIGH DEMAND", localYard: "Bapatla", localPrice: 7880, bestYard: "Guntur", bestPrice: 8250 }
    ]
  },
  prakasam: {
    id: "prakasam",
    name: "Prakasam",
    short: "PKM",
    region: "South Coastal",
    belt: "Ongole / Darsi / Markapur",
    villages: ["Ongole", "Darsi", "Markapur", "Kandukur"],
    lat: 15.51,
    lon: 80.05,
    points: "174,218 204,222 208,248 222,282 182,286 164,252",
    cx: 192,
    cy: 255,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 175, safeLimit: 340, demand: "HIGH DEMAND", localYard: "Darsi", localPrice: 2600, bestYard: "Darsi", bestPrice: 2600 },
      { cropKey: "bengal_gram", name: "Bengal Gram (Chana)", nameTe: "శనగలు", supplyAcres: 205, safeLimit: 225, demand: "BALANCED", localYard: "Ongole", localPrice: 5850, bestYard: "Guntur", bestPrice: 6250 },
      { cropKey: "tobacco", name: "Tobacco", nameTe: "పొగాకు", supplyAcres: 155, safeLimit: 220, demand: "BALANCED", localYard: "Ongole", localPrice: 24500, bestYard: "Guntur", bestPrice: 26100 }
    ]
  },
  nellore: {
    id: "nellore",
    name: "SPSR Nellore",
    short: "NLR",
    region: "South Coastal",
    belt: "Nellore / Kavali / Gudur",
    villages: ["Nellore", "Kavali", "Gudur", "Atmakur"],
    lat: 14.44,
    lon: 79.99,
    points: "182,286 222,282 224,334 188,338 176,312",
    cx: 200,
    cy: 312,
    crops: [
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 295, safeLimit: 360, demand: "BALANCED", localYard: "Nellore", localPrice: 2520, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "lemon", name: "Lemon / Citrus", nameTe: "నిమ్మ", supplyAcres: 120, safeLimit: 190, demand: "HIGH DEMAND", localYard: "Gudur", localPrice: 3800, bestYard: "Vijayawada", bestPrice: 4450 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 95, safeLimit: 185, demand: "HIGH DEMAND", localYard: "Kavali", localPrice: 7400, bestYard: "Tirupati", bestPrice: 7750 }
    ]
  },
  tirupati: {
    id: "tirupati",
    name: "Tirupati",
    short: "TPT",
    region: "South Coastal",
    belt: "Tirupati / Srikalahasti / Sullurpeta",
    villages: ["Tirupati", "Srikalahasti", "Sullurpeta", "Gudur"],
    lat: 13.63,
    lon: 79.42,
    points: "176,338 224,334 220,382 184,386 168,360",
    cx: 196,
    cy: 360,
    crops: [
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 145, safeLimit: 220, demand: "BALANCED", localYard: "Tirupati", localPrice: 7520, bestYard: "Adoni", bestPrice: 7780 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 165, safeLimit: 310, demand: "HIGH DEMAND", localYard: "Srikalahasti", localPrice: 2490, bestYard: "Nellore", bestPrice: 2540 },
      { cropKey: "mango", name: "Mango", nameTe: "మామిడి", supplyAcres: 130, safeLimit: 240, demand: "HIGH DEMAND", localYard: "Tirupati", localPrice: 4350, bestYard: "Chittoor", bestPrice: 4950 }
    ]
  },

  // === RAYALASEEMA (7) ===
  kurnool: {
    id: "kurnool",
    name: "Kurnool",
    short: "KNL",
    region: "Rayalaseema",
    belt: "Kurnool / Adoni / Pattikonda",
    villages: ["Kurnool", "Adoni", "Pattikonda", "Yemmiganur"],
    lat: 15.83,
    lon: 78.04,
    points: "66,196 124,188 134,226 98,244 62,226",
    cx: 97,
    cy: 215,
    crops: [
      { cropKey: "onion", name: "Onion", nameTe: "ఉల్లి", supplyAcres: 225, safeLimit: 210, demand: "GLUT RISK", localYard: "Kurnool", localPrice: 1650, bestYard: "Vijayawada", bestPrice: 2150 },
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 175, safeLimit: 200, demand: "BALANCED", localYard: "Pattikonda", localPrice: 1000, bestYard: "Madanapalle", bestPrice: 1950 },
      { cropKey: "cotton", name: "Cotton", nameTe: "పత్తి", supplyAcres: 215, safeLimit: 280, demand: "BALANCED", localYard: "Adoni", localPrice: 8020, bestYard: "Guntur", bestPrice: 8320 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 165, safeLimit: 280, demand: "HIGH DEMAND", localYard: "Kurnool", localPrice: 7450, bestYard: "Adoni", bestPrice: 7780 }
    ]
  },
  nandyal: {
    id: "nandyal",
    name: "Nandyal",
    short: "NDL",
    region: "Rayalaseema",
    belt: "Nandyal / Banaganapalle / Allagadda",
    villages: ["Nandyal", "Banaganapalle", "Allagadda", "Dhone"],
    lat: 15.48,
    lon: 78.48,
    points: "124,188 168,180 164,252 126,258 134,226",
    cx: 146,
    cy: 224,
    crops: [
      { cropKey: "bengal_gram", name: "Bengal Gram (Chana)", nameTe: "శనగలు", supplyAcres: 190, safeLimit: 220, demand: "BALANCED", localYard: "Nandyal", localPrice: 5900, bestYard: "Guntur", bestPrice: 6250 },
      { cropKey: "paddy", name: "Paddy", nameTe: "వరి", supplyAcres: 180, safeLimit: 330, demand: "HIGH DEMAND", localYard: "Allagadda", localPrice: 2510, bestYard: "Tenali", bestPrice: 2590 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 95, safeLimit: 185, demand: "HIGH DEMAND", localYard: "Nandyal", localPrice: 2220, bestYard: "Guntur", bestPrice: 2380 }
    ]
  },
  anantapur: {
    id: "anantapur",
    name: "Anantapur",
    short: "ATP",
    region: "Rayalaseema",
    belt: "Anantapur / Tadipatri / Gooty",
    villages: ["Anantapur", "Tadipatri", "Gooty", "Kalyandurg"],
    lat: 14.68,
    lon: 77.60,
    points: "62,226 98,244 126,258 118,304 68,302 50,264",
    cx: 87,
    cy: 270,
    crops: [
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 230, safeLimit: 260, demand: "BALANCED", localYard: "Anantapur", localPrice: 7420, bestYard: "Adoni", bestPrice: 7780 },
      { cropKey: "banana", name: "Banana", nameTe: "అరటి", supplyAcres: 145, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Tadipatri", localPrice: 1890, bestYard: "Hyderabad", bestPrice: 2280 },
      { cropKey: "sweet_orange", name: "Sweet Orange", nameTe: "బత్తాయి", supplyAcres: 110, safeLimit: 195, demand: "HIGH DEMAND", localYard: "Anantapur", localPrice: 3600, bestYard: "Vijayawada", bestPrice: 4200 }
    ]
  },
  kadapa: {
    id: "kadapa",
    name: "YSR Kadapa",
    short: "KDP",
    region: "Rayalaseema",
    belt: "Kadapa / Proddatur / Pulivendula",
    villages: ["Kadapa", "Proddatur", "Pulivendula", "Mydukur"],
    lat: 14.47,
    lon: 78.82,
    points: "126,258 164,252 176,312 134,316 118,304",
    cx: 146,
    cy: 286,
    crops: [
      { cropKey: "banana", name: "Banana", nameTe: "అరటి", supplyAcres: 195, safeLimit: 215, demand: "BALANCED", localYard: "Pulivendula", localPrice: 1850, bestYard: "Hyderabad", bestPrice: 2280 },
      { cropKey: "turmeric", name: "Turmeric", nameTe: "పసుపు", supplyAcres: 110, safeLimit: 190, demand: "HIGH DEMAND", localYard: "Kadapa", localPrice: 12600, bestYard: "Duggirala", bestPrice: 13400 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 125, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Proddatur", localPrice: 7490, bestYard: "Adoni", bestPrice: 7780 }
    ]
  },
  sri_sathya_sai: {
    id: "sri_sathya_sai",
    name: "Sri Sathya Sai",
    short: "SSS",
    region: "Rayalaseema",
    belt: "Puttaparthi / Madakasira / Hindupur",
    villages: ["Puttaparthi", "Madakasira", "Hindupur", "Dharmavaram"],
    lat: 14.17,
    lon: 77.81,
    points: "68,302 118,304 134,316 128,358 84,358 64,332",
    cx: 98,
    cy: 330,
    crops: [
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 175, safeLimit: 240, demand: "HIGH DEMAND", localYard: "Madakasira", localPrice: 7530, bestYard: "Adoni", bestPrice: 7780 },
      { cropKey: "maize", name: "Maize", nameTe: "మొక్కజొన్న", supplyAcres: 90, safeLimit: 180, demand: "HIGH DEMAND", localYard: "Hindupur", localPrice: 2250, bestYard: "Bengaluru", bestPrice: 2460 },
      { cropKey: "tamarind", name: "Tamarind", nameTe: "చింతపండు", supplyAcres: 85, safeLimit: 160, demand: "HIGH DEMAND", localYard: "Hindupur", localPrice: 9800, bestYard: "Guntur", bestPrice: 10900 }
    ]
  },
  annamayya: {
    id: "annamayya",
    name: "Annamayya",
    short: "ANN",
    region: "Rayalaseema",
    belt: "Madanapalle / Rayachoti / Rajampet",
    villages: ["Madanapalle", "Rayachoti", "Rajampet", "Pileru"],
    lat: 13.55,
    lon: 78.50,
    points: "134,316 176,312 168,360 132,374 128,358",
    cx: 150,
    cy: 344,
    crops: [
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 230, safeLimit: 210, demand: "GLUT RISK", localYard: "Madanapalle", localPrice: 1750, bestYard: "Guntur", bestPrice: 2150 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 120, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Rayachoti", localPrice: 7410, bestYard: "Tirupati", bestPrice: 7750 },
      { cropKey: "mango", name: "Mango", nameTe: "మామిడి", supplyAcres: 115, safeLimit: 205, demand: "HIGH DEMAND", localYard: "Rajampet", localPrice: 4300, bestYard: "Tirupati", bestPrice: 4850 }
    ]
  },
  chittoor: {
    id: "chittoor",
    name: "Chittoor",
    short: "CTR",
    region: "Rayalaseema",
    belt: "Chittoor / Palamaner / Kuppam",
    villages: ["Chittoor", "Palamaner", "Kuppam", "Nagari"],
    lat: 13.22,
    lon: 79.10,
    points: "132,374 168,360 184,386 164,412 126,404",
    cx: 154,
    cy: 388,
    crops: [
      { cropKey: "mango", name: "Mango", nameTe: "మామిడి", supplyAcres: 195, safeLimit: 250, demand: "BALANCED", localYard: "Chittoor", localPrice: 4450, bestYard: "Chittoor", bestPrice: 5100 },
      { cropKey: "tomato", name: "Tomato", nameTe: "టమాటా", supplyAcres: 150, safeLimit: 185, demand: "BALANCED", localYard: "Palamaner", localPrice: 1820, bestYard: "Madanapalle", bestPrice: 1980 },
      { cropKey: "groundnut", name: "Groundnut", nameTe: "వేరుశనగ", supplyAcres: 115, safeLimit: 210, demand: "HIGH DEMAND", localYard: "Chittoor", localPrice: 7480, bestYard: "Tirupati", bestPrice: 7750 }
    ]
  }
};

for (const [id, dist] of Object.entries(AP_DISTRICTS)) {
  const ov = DISTRICT_SOIL_OVERRIDES[id] || DISTRICT_SOIL_OVERRIDES.eluru;
  const base = AP_SOIL_CLASSES[ov.cls] || AP_SOIL_CLASSES.red_sandy_loam;
  dist.soilType = base.soilType;
  dist.soilMeta = {
    phRange: base.phRange,
    ph: base.ph,
    sandPct: base.sandPct,
    clayPct: base.clayPct,
    siltPct: base.siltPct,
    soc: base.soc,
    texture: base.texture,
    waterRetention: base.waterRetention,
    agroClimaticZone: ov.agroClimaticZone,
    irrigationSource: ov.irrigationSource,
    suitableCrops: ov.suitableCrops,
    fitBadge: base.fitBadge
  };
}

export function getCropSoilFit(district, cropKey) {
  const suitable = district?.soilMeta?.suitableCrops || [];
  const isPrimary = suitable.includes(cropKey);
  return {
    isPrimary,
    label: isPrimary ? district?.soilMeta?.fitBadge || "Soil Matched" : "Adaptable (Managed)"
  };
}
