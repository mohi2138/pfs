// Server copy of the card definitions (Cards 2-19 field lists) from
// client/src/pages/firmHistoryCards.js - used to print the Bangla PDF.
// If you add or rename a field in the client file, make the same change here.
const YN = ["Yes", "No"];
const YNP = ["Yes", "No", "Partial"];
const field = (k, l, t = "text", more = {}) => ({ k, l, t, ...more });
const yn = (k, l) => field(k, l, "select", { opts: YN });
const ynp = (k, l) => field(k, l, "select", { opts: YNP });
const multi = (k, l, opts) => field(k, l, "multi", { opts });
const heading = (l) => ({ t: "heading", l });
const column = (k, l, t = "text", more = {}) => ({ k, l, t, ...more });
const rows = (k, l, cols, more = {}) => ({ k, l, t: "rows", cols, ...more });

const riskFields = [
  field("riskType", "Type / name of risk mitigation"),
  field("riskDate", "Date of risk mitigation", "date"),
  field("assessor", "Name of the assessor"),
  rows("risks", "List of risks", [
    column("risk", "Risk"),
    column("whoHow", "Who / what is harmed and how"),
    column("damage", "Possible extent of damage"),
    column("solution", "Solution"),
  ]),
  field("plan", "Management plan", "textarea"),
  rows("reviewers", "Reviewer / examiner", [
    column("name", "Name"),
    column("date", "Date", "date"),
  ]),
];

export const soilMoreFields = [
  heading("Risk identification – farm (place / soil)"),
  ...riskFields,
  rows("sterilization", "Soil sterilization info (if applicable)", [
    column("chemical", "Chemical used"),
    column("place", "Place of application"),
    column("date", "Date of application", "date"),
    column("quantity", "Quantity"),
    column("method", "Method of application"),
    column("applicator", "Applicator's name"),
  ]),
];

const yearFields = [
  field("year", "Year (20__)"),
  field("tillageMethod", "Land preparation – method"),
  field("tillageStart", "Land preparation – start date", "date"),
  field("tillageEnd", "Land preparation – end date", "date"),
  yn("improvedTools", "Improved farm equipment used (power tiller, tractor, seeder…)?"),
  field("improvedToolsNote", "Equipment – please specify"),
  ynp("organicUsed", "Organic fertilizer used?"),
  multi("organicTypes", "Type of organic fertilizer", ["Cow dung", "Compost", "Other"]),
  field("organicOtherName", "Other organic fertilizer – name"),
  field("organicRate", "Organic fertilizer rate (kg, per decimal)"),
  ynp("organicTested", "Cow dung / compost tested?"),
  field("organicTestMethod", "Organic fertilizer testing methods"),
  ynp("chemicalUsed", "Chemical fertilizer used?"),
  multi("chemicalTypes", "Fertilizers applied", ["Urea", "TSP", "Potash", "Khoil (oil-cake)", "Gypsum", "Boron", "Zinc", "Other"]),
  field("chemicalOtherName", "Other fertilizer – name"),
  field("chemicalRate", "Fertilizer rate (kg, per decimal)"),
  ynp("improvedSeed", "Improved / good quality seed collected and sown?"),
  multi("seedSource", "Seed source", ["Own", "Registered dealer", "Neighbour", "Other"]),
  yn("spacingFollowed", "Correct planting distance followed?"),
  ynp("timelyIrrigation", "Irrigation applied on time?"),
  multi("irrigationSources", "Irrigation water source", ["Rain", "River", "Canal", "Shallow tubewell", "Deep tubewell", "Pond", "Ditch / pit", "Adjacent enclosure"]),
  ynp("waterTested", "Irrigation water tested?"),
  ynp("drainage", "Field drainage available?"),
  ynp("weedControl", "Weeds controlled?"),
  multi("weedMethods", "Weed control method", ["Weeding", "Mechanical", "Chemical", "Other"]),
  field("pestMethod", "Disease & pest control method", "select", { opts: ["General", "IPM", "ICM"] }),
  yn("improvedPostHarvest", "Improved post-harvest management adopted?"),
  yn("diseaseOccurred", "Disease occurrence?"),
  yn("pestOccurred", "Pest occurrence?"),
  field("outbreakSeason", "Disease / pest outbreak – season"),
  field("outbreakDaysAfterPlanting", "Disease / pest outbreak – days after planting"),
];

export const extraCards = [
  {
    key: "gmo", title: "GMO Products", bn: "জিএমও পণ্য", fields: [
      yn("gmoCrop", "Is it a GMO crop?"),
      field("adviser", "Adviser's name, designation & workplace"),
    ],
  },
  {
    key: "fertilizer", title: "Fertilizer (Chemical / Organic)", bn: "সার (রাসায়নিক/জৈব)", fields: [
      multi("types", "Which fertilizer was used?", ["Chemical fertilizer", "Organic fertilizer"]),
      rows("sellers", "Fertilizer seller's name, address & purchase date", [
        column("name", "Seller name"), column("address", "Address"), column("purchaseDate", "Purchase date", "date"),
      ]),
      rows("purchases", "Purchased fertilizer – name, total quantity & price", [
        column("name", "Fertilizer name (Urea, TSP, MoP, DAP, Gypsum, Zinc…)"),
        column("quantity", "Quantity"), column("price", "Price (৳)", "number"),
      ]),
      field("basis", "On what basis was fertilizer applied?", "select", { opts: ["Soil analysis", "Technically skilled person / institution"] }),
      field("adviser", "Adviser's name, designation & workplace"),
      heading("(a) Chemical fertilizer application"),
      rows("chemicalApplications", "Chemical fertilizer applications", [
        column("name", "Fertilizer name"), column("quantity", "Quantity"), column("date", "Date applied", "date"),
        column("applicator", "Applicator's name"), column("method", "Method"),
      ]),
      heading("(b) Organic fertilizer application"),
      rows("organicApplications", "Organic fertilizer applications", [
        column("name", "Fertilizer name"), column("quantity", "Quantity"), column("tested", "Tested?", "select", { opts: YN }),
        column("date", "Date applied", "date"), column("applicator", "Applicator's name"), column("method", "Method"),
      ]),
      heading("Fertilizer-related risk identification"),
      ...riskFields,
    ],
  },
  {
    key: "irrigation", title: "Irrigation / Water", bn: "সেচ/পানি", fields: [
      field("source", "Irrigation water source"),
      yn("waterTested", "Irrigation / wash water tested (with proof)?"),
      yn("treatedIfRisk", "If there is a risk, was it treated?"),
      yn("otherSourceIfRisk", "If there is a risk, was water from another source used?"),
      yn("drainage", "Drainage system available?"),
      yn("nationalPolicy", "National policy followed in irrigation testing?"),
      heading("(a) Other irrigation information"),
      rows("applications", "Irrigation records", [
        column("amount", "Irrigation amount"), column("cost", "Cost / percentage"),
        column("providerDate", "Provider name & date"), column("method", "Application method"),
        column("reason", "Reason for irrigation"), column("adviser", "Adviser name, designation & mobile"),
      ]),
      heading("Irrigation-related risk identification"),
      ...riskFields,
    ],
  },
  {
    key: "agrochemicals", title: "Agrochemicals / Pesticides", bn: "রাসায়নিক দ্রব্য/বালাইনাশক", fields: [
      yn("boughtOnAdvice", "Bought on advice of a qualified person / institution?"),
      rows("sellers", "Seller's name & address", [column("nameAddress", "Seller name & address")]),
      rows("products", "Chemical name, purchase date & expiry date", [
        column("name", "Name"), column("quantity", "Quantity"), column("purchaseDate", "Purchase date", "date"),
        column("expiryDate", "Expiry date", "date"),
      ]),
      yn("phiFollowed", "Applied in accordance with PHI?"),
      yn("skilledApplicator", "Applied by a skilled person (with proof)?"),
      yn("ppeUsed", "Applicator wore PPE while spraying (with proof)?"),
      field("adviser", "Adviser's name & designation"),
      yn("equipmentWashed", "Equipment properly washed after each application?"),
      yn("storedSafely", "Chemicals stored & used in a safe place with warning notice?"),
      yn("mrlTested", "MRL test done?"),
      heading("Disease & insect attack – symptoms and actions taken"),
      rows("pestRecords", "Disease / pest records", [
        column("crop", "Crop name"), column("symptom", "Attack symptom"), column("pestName", "Disease / pest name"),
        column("chemical", "Chemical / pesticide used"), column("dose", "Dose (g / ml per litre)"),
        column("applicator", "Applicator's name"), column("dateMethod", "Date & method of application"),
        column("daysBeforeHarvest", "Days before harvest sprayed"), column("adviser", "Adviser name, designation & mobile"),
      ]),
    ],
  },
  {
    key: "intercultural", title: "Other Intercultural Operations", bn: "অন্যান্য আন্তঃপরিচর্যা", fields: [
      rows("records", "Weeding, mulching, traps & others", [
        column("type", "Type of operation"), column("date", "Date", "date"), column("doneBy", "Done by"),
        column("method", "Method"), column("adviser", "Adviser name, designation & mobile"), column("other", "Other"),
      ]),
    ],
  },
  {
    key: "harvestStorage", title: "Harvesting & Post-harvest Handling", bn: "ফসল সংগ্রহ ও সংগ্রহ পরবর্তী ব্যবস্থাপনা", fields: [
      field("container", "Container used for harvesting"), field("harvestDate", "Date of harvest", "date"),
      field("harvestQuantity", "Quantity harvested"),
      yn("chemicalContainersLabeled", "Containers for chemicals / waste / harmful materials clearly labelled?"),
      yn("cropContainerSeparate", "Crop containers stored apart from chemicals, fertilizer & soil inputs?"),
      yn("waxing", "Crop waxed?"), yn("sorting", "Crop sorted?"), yn("grading", "Graded?"), yn("packaging", "Packaged?"),
      yn("handlingAreaSeparate", "Grease, oil, fuel & farm machinery kept apart from post-harvest handling / packing / storage area?"),
      yn("wasteDrainageSeparate", "Toilet waste, effluent & drains kept away from production area?"),
      yn("equipmentCleaned", "Farm area & equipment cleaned regularly?"),
      yn("packHouseLighting", "Adequate lighting in packing house?"),
      yn("equipmentStorageSeparate", "Equipment & tools stored apart from packing / handling area?"),
      yn("animalsKeptAway", "Domestic animals kept away from field & packing house?"),
    ],
  },
  {
    key: "workerHealth", title: "Worker Health Care", bn: "কর্মীর স্বাস্থ্য পরিচর্যা", fields: [
      yn("healthSignsDisplayed", "Health & safety instructions displayed in important places?"),
      yn("hygienicToilets", "Hygienic toilets for workers?"), yn("handWashAfterToilet", "Hands washed with soap after toilet use?"),
      yn("toiletSeparate", "Toilet separate from field / handling & storage areas?"),
      yn("handWashBeforeHarvest", "Hands washed with soap before harvest work?"),
      yn("ipmWhileSpraying", "IPM method followed when spraying?"),
      yn("eatsOrSmokesWhileSpraying", "Workers smoke / eat during spraying?"),
      yn("handWashAfterInputs", "Hands washed after applying fertilizer & pesticide?"),
      yn("toiletsCleaned", "Toilets cleaned regularly?"), yn("safeWater", "Safe drinking water for workers?"),
      yn("accommodation", "Accommodation for workers?"),
      yn("transportIfNoAccommodation", "Transport arranged if no accommodation?"),
      yn("sixMonthlyCheckup", "Workers' health checked every 6 months (with certificate)?"),
    ],
  },
  {
    key: "traceability", title: "Traceability", bn: "ট্রেসেবিলিটি", fields: [
      yn("siteLabeled", "Production site identified by a name / sign?"),
      yn("packagedNamed", "Packaged product has name & number?"),
      yn("supplyRecords", "Supply date & detailed destination (full address) recorded?"),
      field("note", "Remarks", "textarea"),
    ],
  },
  {
    key: "training", title: "Producer / Farmer Training", bn: "প্রশিক্ষণ সংক্রান্ত তথ্যাবলী", fields: [
      rows("records", "Training records", [
        column("nameAddress", "Name & address"), column("topic", "Training subject"),
        column("institute", "Training provider"), column("durationDate", "Duration & dates"),
      ]),
    ],
  },
  {
    key: "otherFarmInfo", title: "Other Farm Information", bn: "খামারের অন্যান্য তথ্য", fields: [
      heading("Number of farm workers"),
      field("fullTimeMale", "Full-time – male", "number"), field("fullTimeFemale", "Full-time – female", "number"),
      field("seasonalMale", "Seasonal – male", "number"), field("seasonalFemale", "Seasonal – female", "number"),
      field("othersCount", "Others"),
      rows("sales", "Sales place & trader", [
        column("place", "Place of sale", "select", { opts: ["Aarat", "Paikari", "Local market", "Retail market"] }),
        column("trader", "Trader's name & address"),
      ]),
    ],
  },
  {
    key: "harvestMgmt", title: "Crop Harvest & Post-harvest Management", bn: "ফসল সংগ্রহ ও সংগ্রহোত্তর ব্যবস্থাপনা", fields: [
      rows("crops", "Harvest records (vegetable / fruit / root crops)", [
        column("crop", "Crop name"), column("harvestDate", "Date of harvest", "date"),
        column("method", "Harvesting method"), column("daysAfterPesticide", "Days after pesticide before harvest"),
        column("yieldKg", "Yield (kg)", "number"), column("chemicalName", "Chemical used on harvested product (if any)"),
        column("distanceKm", "Distance to market (km)", "number"), column("travelTime", "Travel time (hh:mm)"),
        column("transportCost", "Transport cost (৳/kg)", "number"),
        column("buyerType", "Buyer type", "select", { opts: ["Paikari", "Retailer", "Consumer", "Other"] }),
        column("price", "Sale price (৳/kg)", "number"), column("totalSales", "Total sales (৳)", "number"),
      ], { sum: ["yieldKg", "totalSales"] }),
    ],
  },
  { key: "otherRisk", title: "Other Risk Identification", bn: "অন্যান্য ঝুঁকি নিরূপণ", fields: riskFields },
  {
    key: "previousYears", title: "Previous 2 Years' Production Info", bn: "ফসল উৎপাদনের পূর্বের তথ্যাবলী – বিগত ২ বছর",
    years: true, fields: yearFields,
  },
  {
    key: "inputStock", title: "Input Purchase & Stock", bn: "উপকরণ ক্রয় এবং স্টক ও বিতরণ", fields: [
      rows("records", "Input purchases & stock register", [
        column("purchaseDate", "Purchase date", "date"), column("description", "Input description"),
        column("billNoAddress", "Bill no. & address"), column("quantity", "Quantity"),
        column("openingStock", "Opening stock"), column("stockDate", "Stock handling – date", "date"),
        column("plotNumber", "Stock handling – plot no."), column("stockQuantity", "Stock handling – quantity"),
        column("stockClosed", "Stock closed"),
      ]),
    ],
  },
  {
    key: "farmInspection", title: "Farm Inspection", bn: "খামার পরিদর্শন সংক্রান্ত তথ্যাবলী", fields: [
      rows("records", "Inspection records", [
        column("date", "Inspection date", "date"), column("inspector", "Inspector's name, designation & mobile"),
        column("type", "Type of inspection"), column("observation", "Observation"),
        column("remarks", "Remarks / recommendation"), column("signature", "Inspector's signature (name)"),
      ]),
    ],
  },
  {
    key: "otherInfo", title: "Other Information", bn: "অন্যান্য তথ্য (প্রযোজ্য ক্ষেত্রে)", fields: [
      field("details", "Other information (if applicable)", "textarea"),
    ],
  },
];
