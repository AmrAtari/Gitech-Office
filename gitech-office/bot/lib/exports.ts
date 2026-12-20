// Document exports for every department: PDF, Word (.docx) and Excel (.xlsx).
// One description of the content (ExportDoc) is written out in the three
// formats. PDF uses Skia from @napi-rs/canvas (real text, Arabic shaping and
// bidi); .docx and .xlsx are zipped XML written here, so no extra packages.

import { GlobalFonts, PDFDocument } from "@napi-rs/canvas";
import { join } from "node:path";
import { contractsOverview, normalizeOrderNumber, type ContractView } from "./contracts.ts";
import type { ServiceReport } from "./model.ts";
import { getRecord, type FilesLike } from "./store.ts";

export const EXPORT_FORMATS = ["pdf", "docx", "xlsx"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type Part = {
  heading: string;
  /** Start this part on a new page. */
  newPage?: boolean;
} & ({ kind: "fields"; rows: [string, string][] } | { kind: "table"; columns: string[]; rows: string[][] });

export type Sheet = { columns: string[]; rows: string[][] };
export type ExportDoc = { title: string; parts: Part[]; /** What the Excel file contains. */ sheets: ({ name: string } & Sheet)[] };

// --- content ------------------------------------------------------------------

const REPORT_SECTIONS: { title: string; fields: [string, string][] }[] = [
  {
    title: "Basic information",
    fields: [
      ["technicianName", "Technician name"], ["technicianId", "Employee #"], ["city", "City"], ["area", "Area"],
      ["visitDate", "Service scheduled on"], ["clientName", "Client"], ["clientAccountNo", "Client account #"],
      ["projectNumber", "Project / job / order number"], ["clientPhone", "Client WhatsApp number"],
    ],
  },
  {
    title: "Contract details",
    fields: [
      ["contractType", "Contract type"], ["purposeOfVisit", "Purpose of the visit"], ["requestedBy", "Service requested by"],
      ["scheduledBy", "Service scheduled by"], ["quotationNo", "Quotation #"], ["callOutReportNo", "Call-out report #"],
      ["maintenancePeriod", "Maintenance period"], ["checklistNo", "Checklist #"],
    ],
  },
  {
    title: "Unit details",
    fields: [
      ["buildingName", "Unit building"], ["equipmentId", "Unit #"], ["unitType", "Unit type"], ["unitGroup", "Unit group"],
      ["buildingAddress", "Route / avenue / location"],
    ],
  },
  {
    title: "Work performed",
    fields: [
      ["workDone", "Technician comments / work done"], ["partsUsed", "Parts used"], ["arrivalTime", "Arrival time"],
      ["startTime", "Starting time"], ["completionTime", "Completion time"], ["totalHours", "Total hours"],
      ["preWorkNotes", "Pre-work notes"], ["afterCompletionNotes", "After-completion notes"], ["pendingWork", "Pending work"],
      ["clientNotes", "Client / customer notes"],
    ],
  },
];

const statusLabel = (s: string) => {
  const t = s.replaceAll("_", " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function reportParts(r: ServiceReport, newPage: boolean): Part[] {
  const parts: Part[] = REPORT_SECTIONS.map((s, i) => ({
    kind: "fields",
    heading: i === 0 ? `${r.reportId} · ${statusLabel(r.status)} — ${s.title}` : s.title,
    newPage: i === 0 && newPage,
    rows: s.fields.map(([key, label]) => [label, r.fields[key]?.trim() || "—"]),
  }));
  const extra: [string, string][] = [];
  if (r.feedback) extra.push(["Client feedback", `${r.feedback.rating}/5${r.feedback.comment ? " — " + r.feedback.comment : ""}`]);
  if (r.safetyIssue) extra.push(["Safety issue", r.safetyIssue.summary]);
  extra.push(["Submitted by", `${r.submittedBy?.name ?? ""} · ${(r.submittedAt ?? "").slice(0, 10)}`]);
  parts.push({ kind: "fields", heading: "Record", rows: extra });
  return parts;
}

function reportSheet(reports: ServiceReport[]): Sheet {
  const fields = REPORT_SECTIONS.flatMap((s) => s.fields);
  return {
    columns: ["Report ID", "Status", ...fields.map(([, label]) => label), "Rating", "Client comment", "Safety issue"],
    rows: reports.map((r) => [
      r.reportId, statusLabel(r.status), ...fields.map(([key]) => r.fields[key] ?? ""),
      r.feedback ? String(r.feedback.rating) : "", r.feedback?.comment ?? "", r.safetyIssue?.summary ?? "",
    ]),
  };
}

export async function reportsDoc(files: FilesLike, ids: string[]): Promise<ExportDoc | null> {
  const reports: ServiceReport[] = [];
  for (const id of new Set(ids)) {
    if (!/^SR-\d{8}-\d+$/.test(id)) continue;
    const r = await getRecord<ServiceReport>(files, "reports", id);
    if (r) reports.push(r);
  }
  if (!reports.length) return null;
  return {
    title: reports.length === 1 ? `Service report ${reports[0]!.reportId}` : `Service reports (${reports.length})`,
    parts: reports.flatMap((r, i) => reportParts(r, i > 0)),
    sheets: [{ name: "Service reports", ...reportSheet(reports) }],
  };
}

const money = (value: string | undefined) => (value ? `${Number(value).toLocaleString("en-US")} AED` : "—");

export function contractPrice(c: { lifts: { price?: string }[] }): string {
  const priced = c.lifts.filter((l) => l.price);
  return priced.length ? String(priced.reduce((n, l) => n + Number(l.price), 0)) : "";
}

export async function contractsListDoc(files: FilesLike, ids: string[]): Promise<ExportDoc | null> {
  const wanted = new Set(ids);
  const contracts = (await contractsOverview(files)).contracts.filter((c) => wanted.has(c.contractId));
  if (!contracts.length) return null;
  const visits = (c: ContractView) => (c.total ? `${c.done} / ${c.total}` : "—");
  const columns = ["Project / contract no.", "Contract for", "Client", "Building", "Order numbers", "Visits", "Price", "Ends", "Status"];
  const rows = contracts.map((c) => [
    c.number, c.covers || "—", c.clientName, c.buildingName, c.lifts.map((l) => l.orderNumber).join(", "),
    visits(c), money(contractPrice(c)), c.endDate, statusLabel(c.state),
  ]);
  return {
    title: "Maintenance contracts",
    parts: [{ kind: "table", heading: "Contracts", columns, rows }],
    sheets: [{ name: "Contracts", columns, rows }],
  };
}

/** Everything about one order number: equipment, contract, scheduled visits and service reports. */
export async function orderDoc(files: FilesLike, contractId: string, orderNumber: string): Promise<ExportDoc | null> {
  const overview = await contractsOverview(files);
  const c = overview.contracts.find((x) => x.contractId === contractId);
  const key = normalizeOrderNumber(orderNumber);
  const lift = c?.lifts.find((l) => normalizeOrderNumber(l.orderNumber) === key);
  if (!c || !lift) return null;
  const reports = overview.reports
    .filter((r) => normalizeOrderNumber(r.orderNumber) === key && (r.contractId === contractId || r.contractId === null))
    .reverse();
  const done = reports.filter((r) => r.contractId === contractId && r.visitNo !== null);
  let next = 0;
  const schedule = [...(c.schedules?.[key] ?? [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((v) => {
      const report = v.cancelled ? undefined : done[next++];
      const status = v.cancelled ? "Cancelled" : report ? `Done (${report.reportId})` : v.date < overview.today ? "Overdue" : "Upcoming";
      return [v.date, status, v.notes];
    });
  const equipment: [string, string][] = [
    ["Order number", lift.orderNumber], ["Description", lift.description || "—"], ["Number of units", lift.units || "—"],
    ["Equipment / unit numbers", lift.equipment || "—"], ["Lift brand", lift.brand || "—"], ["Capacity (kg)", lift.capacity || "—"],
    ["Number of stops", lift.stops || "—"], ["Speed (m/s)", lift.speed || "—"], ["Price of this order", money(lift.price)],
  ];
  const contract: [string, string][] = [
    ["Contract", c.number], ...(c.covers ? [["Contract for", c.covers] as [string, string]] : []), ["Status", statusLabel(c.state)], ["Client", c.clientName], ["Phone", c.clientPhone || "—"],
    ["Building", c.buildingName], ["City / area", [c.city, c.area].filter(Boolean).join(" · ") || "—"], ["Contract type", c.contractType],
    ["Start date", c.startDate], ["End date", c.endDate], ["Price of the whole contract", money(contractPrice(c))], ["Notes", c.notes || "—"],
  ];
  const scheduleColumns = ["Date", "Status", "Notes"];
  const reportColumns = ["Report", "Visit date", "Purpose", "Technician", "Work done"];
  const reportRows = reports.map((r) => [r.reportId, r.visitDate, r.purpose, r.technicianName, r.workDone]);
  return {
    title: `Order ${lift.orderNumber} — ${c.clientName}`,
    parts: [
      { kind: "fields", heading: "Equipment", rows: equipment },
      { kind: "fields", heading: "Contract", rows: contract },
      { kind: "table", heading: "Scheduled maintenance visits", columns: scheduleColumns, rows: schedule },
      { kind: "table", heading: "Service reports", columns: reportColumns, rows: reportRows },
    ],
    sheets: [
      { name: "Order", columns: ["Detail", "Value"], rows: [...equipment, ...contract] },
      { name: "Scheduled visits", columns: scheduleColumns, rows: schedule },
      { name: "Service reports", columns: reportColumns, rows: reportRows },
    ],
  };
}

// --- PDF ----------------------------------------------------------------------

let fontReady = false;

export function toPdf(doc: ExportDoc): Uint8Array {
  if (!fontReady) {
    GlobalFonts.registerFromPath(join(process.cwd(), "bot", "lib", "fonts", "NotoNaskhArabic.ttf"), "Noto");
    fontReady = true;
  }
  const W = 595, H = 842, M = 40, LINE = 14;
  const pdf = new PDFDocument({ title: doc.title });
  let ctx = pdf.beginPage(W, H);
  let y = M;
  const font = (bold = false, size = 10) => {
    ctx.font = `${bold ? "bold " : ""}${size}px sans-serif, Noto`;
  };
  const newPage = () => {
    pdf.endPage();
    ctx = pdf.beginPage(W, H);
    y = M;
  };
  const room = (h: number) => {
    if (y + h > H - M) newPage();
  };
  const wrap = (text: string, width: number): string[] => {
    const out: string[] = [];
    for (const para of text.split(/\r?\n/)) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width <= width) { line = test; continue; }
        if (line) out.push(line);
        line = word;
        while (line.length > 1 && ctx.measureText(line).width > width) {
          let cut = line.length - 1;
          while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > width) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      out.push(line);
    }
    return out;
  };
  /** One table row. A cell taller than the page continues on the next page. */
  const row = (cells: string[], widths: number[], header = false, labelFirst = false) => {
    const lines = cells.map((text, i) => {
      font(header || (labelFirst && i === 0), 9.5);
      return wrap(text, widths[i]! - 8);
    });
    const count = Math.max(...lines.map((l) => l.length));
    room(Math.min(count, 4) * LINE + 6);
    for (let k = 0; k < count; k++) {
      room(LINE + 6);
      let x = M;
      lines.forEach((cell, i) => {
        font(header || (labelFirst && i === 0), 9.5);
        ctx.fillStyle = header || (labelFirst && i === 0) ? "#6f6b67" : "#201e1b";
        if (cell[k]) ctx.fillText(cell[k]!, x + 4, y + 11);
        x += widths[i]!;
      });
      y += LINE;
    }
    ctx.fillStyle = "#e6e4e0";
    ctx.fillRect(M, y + 3, W - 2 * M, 0.7);
    y += 7;
  };

  font(true, 9);
  ctx.fillStyle = "#6f6b67";
  ctx.fillText("GITECH — Lift & Escalators", M, y + 9);
  y += 20;
  font(true, 16);
  ctx.fillStyle = "#201e1b";
  for (const line of wrap(doc.title, W - 2 * M)) {
    ctx.fillText(line, M, y + 16);
    y += 21;
  }
  y += 4;
  ctx.fillStyle = "#d72d34";
  ctx.fillRect(M, y, W - 2 * M, 2);
  y += 12;

  for (const part of doc.parts) {
    if (part.newPage) newPage();
    room(70);
    y += 10;
    font(true, 11);
    ctx.fillStyle = "#d72d34";
    for (const line of wrap(part.heading, W - 2 * M)) {
      ctx.fillText(line, M, y + 11);
      y += 15;
    }
    ctx.fillStyle = "#f7be2b";
    ctx.fillRect(M, y + 1, W - 2 * M, 1.4);
    y += 8;
    if (part.kind === "fields") {
      for (const [label, value] of part.rows) row([label, value], [170, W - 2 * M - 170], false, true);
    } else {
      // The last column holds the free text, so it gets twice the space.
      const n = part.columns.length;
      const unit = (W - 2 * M) / (n + 1);
      const widths = part.columns.map((_, i) => (i === n - 1 ? unit * 2 : unit));
      row(part.columns, widths, true);
      if (!part.rows.length) row(["—", ...Array<string>(n - 1).fill("")], widths);
      for (const r of part.rows) row(r, widths);
    }
  }
  pdf.endPage();
  return new Uint8Array(pdf.close());
}

// --- zipped XML (docx, xlsx) ----------------------------------------------------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip archive with stored (uncompressed) entries. */
function zip(entries: [string, string][]): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const file = Buffer.from(name, "utf8");
    const data = Buffer.from(text, "utf8");
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x21, 12); // 1980-01-01
    head.writeUInt32LE(crc32(data), 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(file.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    head.copy(dir, 6, 4, 30);
    dir.writeUInt32LE(offset, 42);
    local.push(head, file, data);
    central.push(dir, file);
    offset += 30 + file.length + data.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, ...central, end]));
}

const xml = (value: string) =>
  value
    // Characters XML 1.0 does not allow at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const PKG = "http://schemas.openxmlformats.org/package/2006";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rootRels = (target: string) =>
  `${XML_HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="${target}"/></Relationships>`;

export function toDocx(doc: ExportDoc): Uint8Array {
  const arabic = /[؀-ۿ]/;
  const para = (text: string, opts: { bold?: boolean; size?: number; color?: string; newPage?: boolean } = {}) =>
    text.split(/\r?\n/).map((line, i) => {
      const rtl = arabic.test(line);
      const size = (opts.size ?? 10) * 2;
      const run = `<w:rPr>${opts.bold ? "<w:b/><w:bCs/>" : ""}${opts.color ? `<w:color w:val="${opts.color}"/>` : ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${rtl ? "<w:rtl/>" : ""}</w:rPr>`;
      return `<w:p><w:pPr>${opts.newPage && i === 0 ? "<w:pageBreakBefore/>" : ""}${rtl ? "<w:bidi/>" : ""}<w:spacing w:before="40" w:after="40"/></w:pPr><w:r>${run}<w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`;
    }).join("");
  const cell = (text: string, width: number, bold: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${bold ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F3F1"/>' : ""}</w:tcPr>${para(text, { bold, size: 9.5 })}</w:tc>`;
  const table = (rows: string[][], widths: number[], bold: (r: number, c: number) => boolean) => {
    const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="E6E4E0"/>`).join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows
      .map((r, i) => `<w:tr>${r.map((t, j) => cell(t, widths[j]!, bold(i, j))).join("")}</w:tr>`)
      .join("")}</w:tbl>`;
  };
  let body = para("GITECH — Lift & Escalators", { bold: true, size: 9, color: "6F6B67" }) + para(doc.title, { bold: true, size: 16 });
  for (const part of doc.parts) {
    body += para(part.heading, { bold: true, size: 11, color: "D72D34", newPage: part.newPage });
    if (part.kind === "fields") body += table(part.rows, [3000, 6600], (_, c) => c === 0);
    else {
      const n = part.columns.length;
      const unit = Math.floor(9600 / (n + 1));
      const widths = part.columns.map((_, i) => (i === n - 1 ? unit * 2 : unit));
      body += table([part.columns, ...(part.rows.length ? part.rows : [["—", ...Array<string>(n - 1).fill("")]])], widths, (r) => r === 0);
    }
  }
  const document = `${XML_HEAD}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:right="1150" w:bottom="1100" w:left="1150"/></w:sectPr></w:body></w:document>`;
  return zip([
    ["[Content_Types].xml", `${XML_HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ["_rels/.rels", rootRels("word/document.xml")],
    ["word/document.xml", document],
  ]);
}

export function toXlsx(doc: ExportDoc): Uint8Array {
  const column = (i: number): string => (i < 26 ? "" : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
  // Every value is written as text, so order numbers keep their zeros and nothing is read as a formula.
  const sheet = (s: Sheet) =>
    `${XML_HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.columns.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="26" customWidth="1"/>`).join("")}</cols><sheetData>${[s.columns, ...s.rows]
      .map((r, y) => `<row r="${y + 1}">${r.map((v, x) => `<c r="${column(x)}${y + 1}" t="inlineStr" s="${y === 0 ? 1 : 2}"><is><t xml:space="preserve">${xml(v.slice(0, 32000))}</t></is></c>`).join("")}</row>`)
      .join("")}</sheetData></worksheet>`;
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const ct = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zip([
    ["[Content_Types].xml", `${XML_HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/>${doc.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${ct}.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", rootRels("xl/workbook.xml")],
    ["xl/workbook.xml", `${XML_HEAD}<workbook xmlns="${main}" xmlns:r="${REL}"><sheets>${doc.sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML_HEAD}<Relationships xmlns="${PKG}/relationships">${doc.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rIdStyles" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${XML_HEAD}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`],
    ...doc.sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]),
  ]);
}

// --- HTTP ---------------------------------------------------------------------

const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function exportResponse(doc: ExportDoc | null, format: ExportFormat): Response {
  if (!doc) return new Response(JSON.stringify({ ok: false, error: "Nothing to export." }), { status: 404, headers: { "content-type": "application/json" } });
  const bytes = format === "pdf" ? toPdf(doc) : format === "docx" ? toDocx(doc) : toXlsx(doc);
  return new Response(bytes as unknown as BodyInit, { headers: { "content-type": MIME[format], "cache-control": "no-store" } });
}
