// English Producer Register PDF using the same tables and page structure as the Bangla PDF.
import path from "path";
import { fileURLToPath } from "url";
import { extraCards, soilMoreFields } from "./firmCards.js";

const fontDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const FONT_REGULAR = path.join(fontDir, "NotoSansBengali-Regular.ttf");
const FONT_BOLD = path.join(fontDir, "NotoSansBengali-Bold.ttf");

const NAVY = "#1f2a6b";
const LINE = "#8f8873";
const HEAD_BG = "#e6eddc";
const LABEL_BG = "#f7f3e8";

const hasContent = (value) => {
  if (Array.isArray(value)) return value.some(hasContent);
  if (value && typeof value === "object") return Object.values(value).some(hasContent);
  return value !== undefined && value !== null && String(value).trim() !== "";
};

const formatValue = (value) => {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(", ");
  if (typeof value === "object") return Object.values(value).map(formatValue).filter(Boolean).join(", ");
  const text = String(value).trim();
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return date ? `${date[3]}/${date[2]}/${date[1]}` : text;
};

const sumColumn = (rows, key) => {
  const total = rows.reduce(
    (sum, row) => sum + (Number(String(row?.[key] ?? "").replace(/[^\d.]/g, "")) || 0),
    0,
  );
  return total ? String(Math.round(total * 100) / 100) : "";
};

const formatAddress = (address) => ({
  village: address?.village || "",
  postOffice: address?.postOffice || "",
  upzilla: address?.upzilla || "",
  district: address?.district || "",
});

// Only fetch the uploaded layout image from Cloudinary, never a user-provided address.
const fetchLayoutImage = async (url) => {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") return null;
    const response = await fetch(parsed, { signal: AbortSignal.timeout(8000) });
    if (!response.ok || !/image\/(png|jpe?g)/i.test(response.headers.get("content-type") || "")) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length <= 8 * 1024 * 1024 ? buffer : null;
  } catch {
    return null;
  }
};

export async function renderEnglishFirmPdf(doc, { firm, user }) {
  doc.registerFont("en", FONT_REGULAR);
  doc.registerFont("enb", FONT_BOLD);
  doc.lineWidth(0.5);

  const L = 40;
  const CW = 515;
  const TOP = 60;
  const BOTTOM = 770;
  let y = TOP;

  const setFont = (bold, size) => doc.font(bold ? "enb" : "en").fontSize(size);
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
    ensure(120);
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

  const drawKeyValue = (rows) => {
    let counter = 0;
    const body = rows.map((row) => {
      if (row.length === 3) return row;
      counter += 1;
      return [String(counter), row[0], row[1]];
    });
    drawGrid(["No.", "Subject", "Information"], [36, 234, 245], body, { labelCols: [1] });
  };

  const drawRowsField = (field, value, { skipTitle = false } = {}) => {
    const rows = (Array.isArray(value) ? value : []).filter((row) => row && typeof row === "object" && hasContent(row));
    if (!skipTitle) subheading(field.l);
    if (!rows.length) {
      note("— No records —");
      return;
    }
    if (field.cols.length <= 6) {
      const serialWidth = 36;
      const colWidth = (CW - serialWidth) / field.cols.length;
      const body = rows.map((row, index) => [
        String(index + 1),
        ...field.cols.map((col) => formatValue(row[col.k])),
      ]);
      if (field.sum) {
        body.push([
          "",
          ...field.cols.map((col, i) =>
            i === 0 ? "Total" : field.sum.includes(col.k) ? sumColumn(rows, col.k) : "",
          ),
        ]);
      }
      drawGrid(
        ["No.", ...field.cols.map((col) => col.l)],
        [serialWidth, ...field.cols.map(() => colWidth)],
        body,
      );
      return;
    }
    rows.forEach((row, index) => {
      ensure(70);
      setFont(true, 9.5);
      doc.fillColor("#333").text(`Record ${index + 1}`, L, y, { width: CW });
      y = doc.y + 2;
      const pairs = field.cols.map((col) => [col.l, formatValue(row[col.k])]);
      const body = [];
      for (let i = 0; i < pairs.length; i += 2) body.push([...pairs[i], ...(pairs[i + 1] || ["", ""])]);
      drawGrid(null, [118, 139.5, 118, 139.5], body, { labelCols: [0, 2] });
    });
    if (field.sum) {
      drawGrid(
        null,
        [257.5, 257.5],
        [["Total", ""], ...field.sum.map((key) => [
          field.cols.find((col) => col.k === key).l,
          sumColumn(rows, key),
        ])],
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
        subheading(field.l);
      } else if (field.t === "rows") {
        flush();
        drawRowsField(field, source[field.k], {
          skipTitle: index === 0 || fields[index - 1].t === "heading",
        });
      } else {
        pending.push([field.l, formatValue(source[field.k])]);
      }
    });
    flush();
  };

  const drawYearsCard = (card, data) => {
    const years = [data?.y1 || {}, data?.y2 || {}];
    const fields = card.fields.filter((field) => field.k !== "year");
    const headings = years.map((year) => `Year: ${formatValue(year.year) || "20____"}`);
    const body = fields.map((field, i) => [
      String(i + 1),
      field.l,
      formatValue(years[0][field.k]),
      formatValue(years[1][field.k]),
    ]);
    drawGrid(["No.", "Production information", headings[0], headings[1]], [36, 209, 135, 135], body, { labelCols: [1] });
  };

  const plotNumber = firm.plotNumber ? String(firm.plotNumber) : "";
  setFont(true, 22);
  doc.fillColor("#000").text("PRODUCER REGISTER", L, 150, { width: CW, align: "center", underline: true });
  setFont(true, 14);
  doc.moveDown(3).text("Farm Production Information for Good Agricultural Practices", L, doc.y, {
    width: CW,
    align: "center",
  });
  const infoTop = doc.y + 40;
  setFont(true, 13);
  doc.fillColor(NAVY).text(plotNumber ? `Plot No.: ${plotNumber}` : "", L, infoTop, { width: CW, align: "center" });
  setFont(false, 12);
  doc.fillColor("#000");
  if (user?.name) doc.text(`Producer: ${user.name}`, L, doc.y + 6, { width: CW, align: "center" });
  if (firm.cropsProduced) doc.text(`Crop: ${formatValue(firm.cropsProduced)}`, L, doc.y + 4, { width: CW, align: "center" });
  setFont(true, 13);
  doc.text("Bangladesh Agricultural Certification Body (BACB)", L, 520, { width: CW, align: "center" });
  doc.text("Department of Agricultural Extension", L, doc.y + 4, { width: CW, align: "center" });
  doc.text("Khamarbari, Dhaka.", L, doc.y + 4, { width: CW, align: "center" });

  newPage();
  heading("1. Producer General Information");
  const permanent = formatAddress(user?.permanentAddress);
  const present = formatAddress(user?.presentAddress);
  const addressRows = (serial, title, address) => [
    [serial, title, ""],
    ["", "Village", address.village],
    ["", "Post Office", address.postOffice],
    ["", "Upazila", address.upzilla],
    ["", "District", address.district],
  ];
  drawKeyValue([
    ["1", "Producer / group name", [user?.name, user?.groupName].filter(Boolean).join(" / ")],
    ["2", "Father's name", user?.fatherName || ""],
    ["3", "Mother's name", user?.motherName || ""],
    ...addressRows("4", "Permanent address", permanent),
    ...addressRows("5", "Present address", present),
    ["6", "Mobile", user?.mobile || ""],
    ["7", "Email (if any)", user?.email || ""],
    ["8", "Website (if any)", user?.website || ""],
  ]);

  heading("2. Farm History & Management");
  subheading("Farm layout");
  const layoutImage = firm.firmLayout ? await fetchLayoutImage(firm.firmLayout) : null;
  if (layoutImage) {
    ensure(250);
    try {
      doc.rect(L, y, CW, 240).stroke(LINE);
      doc.image(layoutImage, L + 4, y + 4, { fit: [CW - 8, 232], align: "center", valign: "center" });
      y += 250;
    } catch {
      note("Unable to include the farm layout image.");
    }
  } else if (firm.firmLayout) {
    note(`Farm layout file: ${firm.firmLayout}`);
  } else {
    note("— No layout provided —");
  }

  subheading("Farm details");
  const boundary = firm.firmBoundary || {};
  drawKeyValue([
    ["Farm line number", formatValue(firm.firmLineNumber)],
    ["Farm mouza", formatValue(firm.firmMouza)],
    [
      "Farm boundary",
      [`East: ${formatValue(boundary.east)}`, `West: ${formatValue(boundary.west)}`, `North: ${formatValue(boundary.north)}`, `South: ${formatValue(boundary.south)}`].join("\n"),
    ],
    ["Union", formatValue(firm.union)],
    ["Upazila", formatValue(firm.upzilla)],
    ["District", formatValue(firm.district)],
    ["Nearby farms description", formatValue(firm.nearbyFirmsDescription)],
    ["Hazardous installations nearby", formatValue(firm.nearbyHazardous)],
    ["Farm Management Plan (FMP) / Internal Control System (ICS)", formatValue(firm.fmpOrIcs)],
    ["Farm establishment year and season", formatValue(firm.firmEstablishmentYear)],
    ["Land ownership", formatValue(firm.firmOwnership)],
    ["Land area (decimals)", formatValue(firm.landAreaDecimals)],
    ["Soil type", formatValue(firm.soilType)],
    ["Production type", formatValue(firm.productionType)],
    ["Crops currently cultivated", formatValue(firm.cropsProduced)],
    ["Number of gardens / trees", formatValue(firm.numberOfTreesOrGardens)],
  ]);

  subheading("Soil Testing Information");
  const soilRow = (title, test = {}) => [
    title,
    formatValue(test.status),
    formatValue(test.testDate),
    formatValue(test.testedBy),
    formatValue(test.testingFee),
    formatValue(test.otherMeasures),
  ];
  drawGrid(
    ["Soil test", "Tested?", "Test date", "Testing center", "Fee", "Corrective measures / other risks"],
    [100, 55, 62, 80, 58, 160],
    [
      soilRow("1. Soil nutrients test", firm.soilNutrients),
      soilRow("2. Soil pH test", firm.phTest),
      soilRow("3. Soil salinity test", firm.soilSalinity),
    ],
    { labelCols: [0] },
  );
  drawFields(soilMoreFields, firm.soilMore);

  heading("3. Plantation & Sowing Inputs");
  drawKeyValue([
    ["Purchased seed / plant quantity", formatValue(firm.purchasedSeedQty)],
    ["Seed / plant seller name", formatValue(firm.sellerName)],
    ["Seed / plant seller address", formatValue(firm.sellerAddress)],
    ["Seed / plant purchase date", formatValue(firm.purchaseDate)],
    ["Price", formatValue(firm.price)],
    ["Variety name", formatValue(firm.varietyName)],
    ["Germination rate", formatValue(firm.germinationRate)],
    ["Purity rate", formatValue(firm.purityRate)],
    ["Healthy seed / plant", formatValue(firm.healthyStatus)],
    ["Sower / planter name", formatValue(firm.sowerName)],
    ["Sowing / planting date", formatValue(firm.sowingDate)],
    ["Sowing method / spacing", formatValue(firm.sowingDistance)],
    ["Seed rate", formatValue(firm.seedNeededPerDecimal)],
    ["Adviser's name and address", formatValue(firm.suggestorName)],
  ]);

  extraCards.forEach((card, index) => {
    heading(`${index + 4}. ${card.title}`);
    if (card.years) drawYearsCard(card, firm[card.key]);
    else drawFields(card.fields, firm[card.key]);
  });

  const generated = new Date(Date.now() + 6 * 3600 * 1000)
    .toISOString()
    .slice(0, 10)
    .split("-")
    .reverse()
    .join("/");
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    setFont(false, 7);
    doc.fillColor("#666");
    doc.text("PRODUCER REGISTER", L, 24, { width: CW, align: "right", lineBreak: false });
    doc.text("Doc No: BACB-OM-P-E/A-06-ARF-6, Issue no- 01; Version: 0; Issue Date: 02-06-2025", L, 790, {
      width: CW,
      lineBreak: false,
    });
    doc.text(`Plot ${plotNumber || "—"} · Generated: ${generated}`, L, 800, { width: CW, lineBreak: false });
    setFont(false, 8);
    doc.text(`Page ${i + 1} / ${range.count}`, L, 812, { width: CW, align: "center", lineBreak: false });
  }
}
