// Bangla "Producer Register" PDF for one plot.
// Layout follows the official BACB form: cover page, 1 general info, 2 farm history (+ soil testing),
// 3 plantation, then sections 4-19. Uses Noto Sans Bengali (SIL Open Font License) so conjunct letters
// and vowel signs are shaped correctly.
import path from "path";
import { fileURLToPath } from "url";
import { extraCards, soilMoreFields } from "./firmCards.js";
import { bnLabels, bnOptions } from "./bnLabels.js";

const fontDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const FONT_REGULAR = path.join(fontDir, "NotoSansBengali-Regular.ttf");
const FONT_BOLD = path.join(fontDir, "NotoSansBengali-Bold.ttf");

const NAVY = "#1f2a6b";
const LINE = "#8f8873";
const HEAD_BG = "#e6eddc";
const LABEL_BG = "#f7f3e8";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const toBnDigits = (value) => String(value).replace(/[0-9]/g, (digit) => BN_DIGITS[digit]);
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const label = (english) => (has(bnLabels, english) ? bnLabels[english] : english);

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;
const formatValue = (value) => {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(", ");
  if (typeof value === "object") return Object.values(value).map(formatValue).filter(Boolean).join(", ");
  const text = String(value).trim();
  const date = isoDate.exec(text);
  if (date) return toBnDigits(`${date[3]}/${date[2]}/${date[1]}`);
  return toBnDigits(has(bnOptions, text) ? bnOptions[text] : text);
};

const hasContent = (value) => {
  if (Array.isArray(value)) return value.some(hasContent);
  if (value && typeof value === "object") return Object.values(value).some(hasContent);
  return value !== undefined && value !== null && String(value).trim() !== "";
};

const sumColumn = (rows, key) => {
  const total = rows.reduce((sum, row) => sum + (Number(String(row?.[key] ?? "").replace(/[^\d.]/g, "")) || 0), 0);
  return total ? String(Math.round(total * 100) / 100) : "";
};

const formatAddress = (address) => ({
  village: address?.village || "",
  postOffice: address?.postOffice || "",
  upzilla: address?.upzilla || "",
  district: address?.district || "",
});

// The layout picture is stored on Cloudinary. Only fetch from there (never from a user-typed address).
const fetchLayoutImage = async (url) => {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") return null;
    const response = await fetch(parsed, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "";
    if (!/image\/(png|jpe?g)/i.test(type)) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length <= 8 * 1024 * 1024 ? buffer : null;
  } catch {
    return null;
  }
};

export async function renderBanglaFirmPdf(doc, { firm, user }) {
  doc.registerFont("bn", FONT_REGULAR);
  doc.registerFont("bnb", FONT_BOLD);
  doc.lineWidth(0.5);

  const L = 40;
  const CW = 515;
  const TOP = 60;
  const BOTTOM = 770;
  let y = TOP;

  const setFont = (bold, size) => doc.font(bold ? "bnb" : "bn").fontSize(size);
  const heightOf = (text, width, bold, size) => {
    setFont(bold, size);
    return doc.heightOfString(String(text), { width });
  };
  const newPage = () => {
    doc.addPage();
    y = TOP;
  };
  const ensure = (height) => {
    if (y + height > BOTTOM) newPage();
  };
  const cell = (text, x, top, width, { bold = false, size = 9, color = "#000", align = "left" } = {}) => {
    setFont(bold, size);
    doc.fillColor(color).text(String(text), x + 4, top + 3, { width: width - 8, align });
  };

  const heading = (text) => {
    ensure(120); // keep the title together with the first rows of its table
    setFont(true, 12.5);
    doc.fillColor(NAVY).text(text, L, y, { width: CW });
    y = doc.y + 2;
    doc.moveTo(L, y).lineTo(L + CW, y).lineWidth(1).stroke(NAVY).lineWidth(0.5);
    y += 6;
  };
  const subheading = (text) => {
    ensure(100);
    setFont(true, 10.5);
    doc.fillColor(NAVY).text(text, L, y, { width: CW });
    y = doc.y + 4;
  };
  const note = (text) => {
    ensure(24);
    setFont(false, 9);
    doc.fillColor("#777").text(text, L, y, { width: CW });
    y = doc.y + 8;
  };

  // Generic table. headers may be null. rows = array of arrays of text. labelCols are shaded label columns.
  const drawGrid = (headers, widths, rows, { labelCols = [] } = {}) => {
    if (!rows.length) return;
    const xs = [];
    let x = L;
    widths.forEach((width) => {
      xs.push(x);
      x += width;
    });
    const headerHeight = headers
      ? Math.max(...headers.map((text, i) => heightOf(text, widths[i] - 8, true, 8.5))) + 8
      : 0;
    const rowHeight = (row) =>
      Math.min(
        BOTTOM - TOP - headerHeight,
        Math.max(18, ...row.map((text, i) => heightOf(text, widths[i] - 8, false, 9) + 8)),
      );
    const drawHeader = () => {
      if (!headers) return;
      headers.forEach((text, i) => {
        doc.rect(xs[i], y, widths[i], headerHeight).fillAndStroke(HEAD_BG, LINE);
        cell(text, xs[i], y, widths[i], { bold: true, size: 8.5, color: NAVY });
      });
      y += headerHeight;
    };

    ensure(headerHeight + rowHeight(rows[0]));
    drawHeader();
    rows.forEach((row) => {
      const height = rowHeight(row);
      if (y + height > BOTTOM) {
        newPage();
        drawHeader();
      }
      row.forEach((text, i) => {
        doc.rect(xs[i], y, widths[i], height).fillAndStroke(labelCols.includes(i) ? LABEL_BG : "#ffffff", LINE);
        cell(text, xs[i], y, widths[i]);
      });
      y += height;
    });
    y += 10;
  };

  // "ক্র. নং | বিষয় | তথ্যাবলী" table. rows = [label, value] or [serial, label, value]
  const drawKeyValue = (rows) => {
    let counter = 0;
    const body = rows.map((row) => {
      if (row.length === 3) return row;
      counter += 1;
      return [toBnDigits(counter), row[0], row[1]];
    });
    drawGrid(["ক্র. নং", "বিষয়", "তথ্যাবলী"], [36, 234, 245], body, { labelCols: [1] });
  };

  // ---- fields of Cards 2-19 (driven by the same definitions as the form) ----
  const drawRowsField = (field, value, { skipTitle = false } = {}) => {
    const rows = (Array.isArray(value) ? value : []).filter((row) => row && typeof row === "object" && hasContent(row));
    if (!skipTitle) subheading(label(field.l));
    if (!rows.length) {
      note("— কোনো তথ্য নেই —");
      return;
    }
    if (field.cols.length <= 6) {
      const serialWidth = 36;
      const colWidth = (CW - serialWidth) / field.cols.length;
      const body = rows.map((row, index) => [toBnDigits(index + 1), ...field.cols.map((col) => formatValue(row[col.k]))]);
      if (field.sum) {
        body.push([
          "",
          ...field.cols.map((col, i) => (i === 0 ? "সর্বমোট" : field.sum.includes(col.k) ? toBnDigits(sumColumn(rows, col.k)) : "")),
        ]);
      }
      drawGrid(
        ["ক্র. নং", ...field.cols.map((col) => label(col.l))],
        [serialWidth, ...field.cols.map(() => colWidth)],
        body,
      );
      return;
    }
    // Wide tables (more than 6 columns): one small two-column-pair block per record
    rows.forEach((row, index) => {
      ensure(70);
      setFont(true, 9.5);
      doc.fillColor("#333").text(`ক্রমিক নং ${toBnDigits(index + 1)}`, L, y, { width: CW });
      y = doc.y + 2;
      const pairs = field.cols.map((col) => [label(col.l), formatValue(row[col.k])]);
      const body = [];
      for (let i = 0; i < pairs.length; i += 2) body.push([...pairs[i], ...(pairs[i + 1] || ["", ""])]);
      drawGrid(null, [118, 139.5, 118, 139.5], body, { labelCols: [0, 2] });
    });
    if (field.sum) {
      drawGrid(
        null,
        [257.5, 257.5],
        [["সর্বমোট", ""], ...field.sum.map((key) => [label(field.cols.find((col) => col.k === key).l), toBnDigits(sumColumn(rows, key))])],
        { labelCols: [0] },
      );
    }
  };

  const drawFields = (fields, data) => {
    const source = data && typeof data === "object" ? data : {};
    let pending = [];
    const flush = () => {
      if (pending.length) drawKeyValue(pending);
      pending = [];
    };
    fields.forEach((field, index) => {
      if (field.t === "heading") {
        flush();
        subheading(label(field.l));
      } else if (field.t === "rows") {
        flush();
        // no second title when the table directly follows a heading / the section title
        const skipTitle = index === 0 || fields[index - 1].t === "heading";
        drawRowsField(field, source[field.k], { skipTitle });
      } else {
        pending.push([label(field.l), formatValue(source[field.k])]);
      }
    });
    flush();
  };

  const drawYearsCard = (card, data) => {
    const years = [data?.y1 || {}, data?.y2 || {}];
    const fields = card.fields.filter((field) => field.k !== "year");
    const head = years.map((year) => `সাল: ${formatValue(year.year) || "২০____"}`);
    const body = fields.map((field, i) => [
      toBnDigits(i + 1),
      label(field.l),
      formatValue(years[0][field.k]),
      formatValue(years[1][field.k]),
    ]);
    drawGrid(["ক্র. নং", "উৎপাদন সংক্রান্ত তথ্যাবলী", head[0], head[1]], [36, 209, 135, 135], body, { labelCols: [1] });
  };

  // ---------------- cover page ----------------
  const plotNumber = firm.plotNumber ? toBnDigits(firm.plotNumber) : "";
  setFont(true, 22);
  doc.fillColor("#000").text("উৎপাদক রেজিস্টার", L, 150, { width: CW, align: "center", underline: true });
  setFont(true, 14);
  doc.moveDown(3).text("বাংলাদেশ উত্তম কৃষি চর্চা অনুসরণে শাক সবজি ও ফল উৎপাদন সম্পর্কিত তথ্যাদি", L, doc.y, {
    width: CW,
    align: "center",
  });
  const infoTop = doc.y + 40;
  setFont(true, 13);
  doc.fillColor(NAVY).text(plotNumber ? `প্লট নং: ${plotNumber}` : "", L, infoTop, { width: CW, align: "center" });
  setFont(false, 12);
  doc.fillColor("#000");
  if (user?.name) doc.text(`উৎপাদক: ${user.name}`, L, doc.y + 6, { width: CW, align: "center" });
  if (firm.cropsProduced) doc.text(`ফসল: ${formatValue(firm.cropsProduced)}`, L, doc.y + 4, { width: CW, align: "center" });
  setFont(true, 13);
  doc.text("বাংলাদেশ এগ্রিকালচারাল সার্টিফিকেশন বডি (বিএসিবি)", L, 520, { width: CW, align: "center" });
  doc.text("কৃষি সম্প্রসারণ অধিদপ্তর", L, doc.y + 4, { width: CW, align: "center" });
  doc.text("খামারবাড়ি, ঢাকা।", L, doc.y + 4, { width: CW, align: "center" });

  // ---------------- 1. general information ----------------
  newPage();
  heading("১. উৎপাদকের সাধারণ তথ্যাবলী");
  const permanent = formatAddress(user?.permanentAddress);
  const present = formatAddress(user?.presentAddress);
  const addressRows = (serial, title, address) => [
    [serial, title, ""],
    ["", "গ্রাম", address.village],
    ["", "পোষ্ট", address.postOffice],
    ["", "উপজেলা", address.upzilla],
    ["", "জেলা", address.district],
  ];
  drawKeyValue([
    [toBnDigits(1), "উৎপাদক/গ্রুপের নাম", [user?.name, user?.groupName].filter(Boolean).join(" / ")],
    [toBnDigits(2), "পিতার নাম", user?.fatherName || ""],
    [toBnDigits(3), "মাতার নাম", user?.motherName || ""],
    ...addressRows(toBnDigits(4), "স্থায়ী ঠিকানা", permanent),
    ...addressRows(toBnDigits(5), "বর্তমান ঠিকানা", present),
    [toBnDigits(6), "মোবাইল", toBnDigits(user?.mobile || "")],
    [toBnDigits(7), "ই-মেইল (যদি থাকে)", user?.email || ""],
    [toBnDigits(8), "ওয়েবসাইট (যদি থাকে)", user?.website || ""],
  ]);

  // ---------------- 2. farm history & management ----------------
  heading("২. খামারের ইতিহাস ও ব্যবস্থাপনা");
  subheading("খামারের লে আউট/নকশা");
  const layoutImage = firm.firmLayout ? await fetchLayoutImage(firm.firmLayout) : null;
  if (layoutImage) {
    ensure(250);
    try {
      doc.rect(L, y, CW, 240).stroke(LINE);
      doc.image(layoutImage, L + 4, y + 4, { fit: [CW - 8, 232], align: "center", valign: "center" });
      y += 250;
    } catch {
      note("লে আউট ছবি যুক্ত করা যায়নি।");
    }
  } else if (firm.firmLayout) {
    note(`লে আউট ফাইল: ${firm.firmLayout}`);
  } else {
    note("— লে আউট দেওয়া হয়নি —");
  }

  subheading("খামারের তথ্য:");
  const boundary = firm.firmBoundary || {};
  drawKeyValue([
    ["খামারের দাগ নং", formatValue(firm.firmLineNumber)],
    ["খামারের মৌজা নং", formatValue(firm.firmMouza)],
    [
      "খামারের চৌহদ্দী",
      [`পূর্বঃ ${formatValue(boundary.east)}`, `পশ্চিমঃ ${formatValue(boundary.west)}`, `উত্তরঃ ${formatValue(boundary.north)}`, `দক্ষিণঃ ${formatValue(boundary.south)}`].join("\n"),
    ],
    ["ইউনিয়ন", formatValue(firm.union)],
    ["উপজেলা", formatValue(firm.upzilla)],
    ["জেলা", formatValue(firm.district)],
    ["পার্শ্ববর্তী খামারের সংক্ষিপ্ত বর্ণনা", formatValue(firm.nearbyFirmsDescription)],
    ["পাশে ইটভাটা বা পরিবেশের ক্ষতি হয় এমন কোনো স্থাপনা আছে কিনা", formatValue(firm.nearbyHazardous)],
    ["খামার ব্যবস্থা পরিকল্পনা (FMP) ও অভ্যন্তরীণ নিয়ন্ত্রক পদ্ধতি (ICS) আছে কিনা", formatValue(firm.fmpOrIcs)],
    ["খামার স্থাপনের বছর এবং মৌসুম", formatValue(firm.firmEstablishmentYear)],
    ["জমির মালিকানা", formatValue(firm.firmOwnership)],
    ["জমির আয়তন (শতাংশ)", formatValue(firm.landAreaDecimals)],
    ["মাটির ধরণ", formatValue(firm.soilType)],
    ["ফসল উৎপাদনের ধরণ", formatValue(firm.productionType)],
    ["বর্তমানে কি ফসল আবাদ হয়েছে", formatValue(firm.cropsProduced)],
    ["বাগান/ গাছের সংখ্যা", formatValue(firm.numberOfTreesOrGardens)],
  ]);

  subheading("মাটি পরীক্ষা সংক্রান্ত তথ্যাবলীঃ");
  const soilRow = (title, test = {}) => [
    title,
    formatValue(test.status),
    formatValue(test.testDate),
    formatValue(test.testedBy),
    formatValue(test.testingFee),
    formatValue(test.otherMeasures),
  ];
  drawGrid(
    ["মাটি পরীক্ষার নাম", "পরীক্ষা করা হয়েছে কিনা", "মাটি পরীক্ষার তারিখ", "মাটি পরীক্ষার কেন্দ্রের নাম", "মাটি পরীক্ষা বাবদ খরচ (টাকা)", "মাটি পরীক্ষার/অন্য কোন ঝুঁকি দেখা দিলে কি ধরণের সংশোধনমূলক ব্যবস্থা নেয়া হয়েছে?"],
    [100, 55, 62, 80, 58, 160],
    [
      soilRow("১. মাটির পুষ্টি উপাদান পরীক্ষা করা হয়েছে কিনা?", firm.soilNutrients),
      soilRow("২. মাটির পিএইচ পরীক্ষা করা হয়েছে কি না?", firm.phTest),
      soilRow("৩. মাটির লবণাক্ততা পরীক্ষা করা হয়েছে কি না?", firm.soilSalinity),
    ],
    { labelCols: [0] },
  );
  drawFields(soilMoreFields, firm.soilMore);

  // ---------------- 3. plantation ----------------
  heading("৩. বপন ও রোপন সামগ্রীর তথ্যাবলী");
  drawKeyValue([
    ["ক্রয়কৃত বীজ/চারার পরিমাণ", formatValue(firm.purchasedSeedQty)],
    ["বীজ/চারা বিক্রেতার নাম", formatValue(firm.sellerName)],
    ["বীজ/চারা বিক্রেতার ঠিকানা", formatValue(firm.sellerAddress)],
    ["বীজ/চারা ক্রয়ের তারিখ", formatValue(firm.purchaseDate)],
    ["বীজের মূল্য", formatValue(firm.price)],
    ["বীজ/চারার জাতের নাম", formatValue(firm.varietyName)],
    ["বীজের অঙ্কুরোদগমের হার", formatValue(firm.germinationRate)],
    ["বীজের বিশুদ্ধতার হার", formatValue(firm.purityRate)],
    ["বীজ/ চারা রোগমুক্ত কিনা", formatValue(firm.healthyStatus)],
    ["বপন/রোপনকারীর নাম", formatValue(firm.sowerName)],
    ["বপন/রোপনের তারিখ", formatValue(firm.sowingDate)],
    ["বপন/রোপনের পদ্ধতি, (বপন/রোপন দূরত্ব সহ)", formatValue(firm.sowingDistance)],
    ["বীজের পরিমাণ/হার", formatValue(firm.seedNeededPerDecimal)],
    ["পরামর্শ প্রদানকারীর নাম ও ঠিকানা", formatValue(firm.suggestorName)],
  ]);

  // ---------------- 4 - 19 ----------------
  extraCards.forEach((card, index) => {
    heading(`${toBnDigits(index + 4)}. ${card.bn}`);
    if (card.years) drawYearsCard(card, firm[card.key]);
    else drawFields(card.fields, firm[card.key]);
  });

  // ---------------- header / footer on every page ----------------
  const generated = toBnDigits(new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10).split("-").reverse().join("/"));
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    setFont(false, 7);
    doc.fillColor("#666");
    doc.text("PRODUCER REGISTER", L, 24, { width: CW, align: "right", lineBreak: false });
    doc.text("Doc No: BACB-OM-P-E/A-06-ARF-6, Issue no- 01; Version: 0; Issue Date: 02-06-2025", L, 790, { width: CW, lineBreak: false });
    doc.text(`প্লট ${plotNumber || "—"} · তৈরির তারিখ: ${generated}`, L, 800, { width: CW, lineBreak: false });
    setFont(false, 8);
    doc.text(`পৃষ্ঠা ${toBnDigits(i + 1)} / ${toBnDigits(range.count)}`, L, 812, { width: CW, align: "center", lineBreak: false });
  }
}
