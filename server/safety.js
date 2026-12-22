// Spray-to-harvest ("safe interval") check, worked out from the records a farmer already enters:
//   - Card 7 disease/pest records: "Days before harvest sprayed" and the spray date typed in "Date & method"
//   - Card 11 harvest records: "Days after pesticide before harvest"
// There is no product-by-product PHI table, so this compares against ONE general minimum for every chemical.
// Change MIN_SAFE_INTERVAL_DAYS to suit; a stricter per-chemical table can be added later.
export const MIN_SAFE_INTERVAL_DAYS = 7;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toAsciiDigits = (value) => String(value ?? "").replace(/[০-৯]/g, (digit) => String(BN_DIGITS.indexOf(digit)));
const cropKey = (name) => String(name || "").trim().toLowerCase();
const DAY_MS = 24 * 60 * 60 * 1000;

const parseDays = (value) => {
  const match = /\d+(?:\.\d+)?/.exec(toAsciiDigits(value));
  return match ? Number(match[0]) : null;
};

// finds 2026-06-05 or 05/06/2026 (day first) inside free text
const parseDate = (value) => {
  const text = toAsciiDigits(value);
  let match = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  match = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);
  if (match) return Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return null;
};

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

export function computeSafety(plot = {}, crop = "", harvestDate = "") {
  const key = cropKey(crop);
  const harvestMs = parseDate(harvestDate);
  const intervals = [];
  let sprayRecords = 0;
  let lastSprayMs = null;

  (plot.agrochemicals?.pestRecords || []).forEach((row) => {
    if (!row || typeof row !== "object") return;
    const rowCrop = cropKey(row.crop);
    if (rowCrop && rowCrop !== key) return; // a record for another vegetable
    if (!row.chemical && !row.dateMethod && !row.daysBeforeHarvest) return; // empty row
    sprayRecords += 1;
    const declared = parseDays(row.daysBeforeHarvest);
    if (declared !== null) intervals.push(declared);
    const sprayMs = parseDate(row.dateMethod);
    if (sprayMs !== null) {
      if (lastSprayMs === null || sprayMs > lastSprayMs) lastSprayMs = sprayMs;
      if (harvestMs !== null && sprayMs <= harvestMs) intervals.push(Math.round((harvestMs - sprayMs) / DAY_MS));
    }
  });
  (plot.harvestMgmt?.crops || []).forEach((row) => {
    if (cropKey(row?.crop) !== key) return;
    const days = parseDays(row.daysAfterPesticide);
    if (days !== null) intervals.push(days);
  });

  const declared = plot.agrochemicals?.phiFollowed || "";
  let status;
  let shortestDays = null;
  if (intervals.length) {
    shortestDays = Math.min(...intervals);
    status = shortestDays >= MIN_SAFE_INTERVAL_DAYS ? "ok" : "warning";
  } else if (sprayRecords === 0) {
    status = "no_spray_recorded";
  } else {
    status = "unknown";
  }
  if (declared === "No" && status !== "warning") status = "warning"; // the farmer himself answered "No" to "PHI followed?"

  return {
    status, // ok | warning | no_spray_recorded | unknown
    minimumDays: MIN_SAFE_INTERVAL_DAYS,
    shortestDays,
    lastSprayDate: lastSprayMs === null ? "" : isoDay(lastSprayMs),
    declaredFollowed: declared, // Yes | No | Partial | ""
  };
}

const done = (status) => status === "Yes";
// Short yes/no summary used by the auditor view
export function computeSummary(plot = {}, crop = "", harvestDate = "") {
  const safety = computeSafety(plot, crop, harvestDate);
  return {
    crop,
    harvestDate,
    lastSprayDate: safety.lastSprayDate,
    safeInterval: safety.status,
    mrlTested: done(plot.agrochemicals?.mrlTested),
    waterTested: done(plot.irrigation?.waterTested),
    soilTested: ["soilNutrients", "phTest", "soilSalinity"].some((name) => done(plot[name]?.status)),
  };
}
