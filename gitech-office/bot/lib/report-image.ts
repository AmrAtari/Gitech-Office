// Renders the GITECH service report as a PNG image (Skia), used for the
// client's WhatsApp copy and for the dashboard's image export. The layout
// mirrors the dashboard's report preview (reportDocHtml in dashboard-page.ts)
// on a white page: logo header, report box, numbered sections as label/value
// rows, client feedback, safety note and footer. Keep the two in step.
// Skia handles Arabic shaping and bidi natively, so Arabic text renders correctly.

import { createCanvas, GlobalFonts, Image, type SKRSContext2D } from "@napi-rs/canvas";
import { join } from "node:path";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import type { ServiceReport } from "./model.ts";

/** Layout width in CSS pixels; the image is drawn at SCALE for a sharp result on phones. */
const WIDTH = 820;
const SCALE = 2;
const PAD = 26; // page padding (body)
const BOX_X = 20; // report box inner padding, horizontal
const BOX_Y = 18; // report box inner padding, vertical
const LABEL_W = 210; // label column (table.kv th)
const CELL_X = 8;
const CELL_Y = 6;
const LINE_H = 19.5; // 13px × 1.5
const FONT = "Noto";
const SANS = "sans-serif";
/** Values: sans-serif like the preview, falling back to Noto Naskh for Arabic. */
const VALUE = `${SANS}, ${FONT}`;

GlobalFonts.registerFromPath(join(process.cwd(), "bot", "lib", "fonts", "NotoNaskhArabic.ttf"), FONT);

// The preview's colours (dashboard-page.ts DOC_CSS), as hex.
const INK = "#201e1b";
const MUTED = "#6f6b67";
const LINE = "#e6e4e0";
const BRAND = "#d72d34";
const BRAND_SOFT = "#fff0ee";
const GOLD = "#f7be2b";
const EMPTY = "#a8a49f";
const MANUAL = "#955706";
const SAFETY_BG = "#fdecea";
const SAFETY_INK = "#b42318";
const WHITE = "#ffffff";

const LOGO_PNG = Buffer.from(DASHBOARD_LOGO.split(",")[1], "base64");

const SECTIONS: { title: string; fields: [string, string][] }[] = [
  {
    title: "1 · Basic information",
    fields: [
      ["technicianName", "Technician name"], ["technicianId", "Employee #"],
      ["city", "City"], ["area", "Area"], ["visitDate", "Service scheduled on"],
      ["clientName", "Client"], ["clientAccountNo", "Client account #"], ["projectNumber", "Project / job / order number"],
      ["clientPhone", "Client WhatsApp number"],
    ],
  },
  {
    title: "2 · Contract details",
    fields: [
      ["contractType", "Contract type"], ["purposeOfVisit", "Purpose of the visit"],
      ["requestedBy", "Service requested by"], ["scheduledBy", "Service scheduled by"],
      ["quotationNo", "Quotation #"], ["callOutReportNo", "Call-out report #"],
      ["maintenancePeriod", "Maintenance period"], ["checklistNo", "Checklist #"],
    ],
  },
  {
    title: "3 · Unit details",
    fields: [
      ["buildingName", "Unit building"], ["equipmentId", "Unit #"], ["unitType", "Unit type"], ["unitGroup", "Unit group"],
      ["buildingAddress", "Route / avenue / location"],
    ],
  },
  {
    title: "4 · Work performed",
    fields: [
      ["workDone", "Technician comments / work done"], ["partsUsed", "Parts used"],
      ["arrivalTime", "Arrival time"], ["startTime", "Starting time"], ["completionTime", "Completion time"], ["totalHours", "Total hours"],
      ["preWorkNotes", "Pre-work notes"], ["afterCompletionNotes", "After-completion notes"], ["pendingWork", "Pending work"],
      ["clientNotes", "Client / customer notes"],
    ],
  },
];

function statusLabel(s: string): string {
  const t = String(s || "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const when = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
};

/** Word-wrap, honouring the text's own line breaks; very long words are broken by character. */
function wrapLines(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of String(text).split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth) { line = test; continue; }
      if (line) lines.push(line);
      line = word;
      while (ctx.measureText(line).width > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  while (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines.length ? lines : [""];
}

function roundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function setSpacing(ctx: SKRSContext2D, px: number) {
  try { (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; } catch { /* older Skia: no letter spacing */ }
}

/**
 * Lay out (draw = false) or draw the page. Returns the page height.
 * Both passes run the same code so the measured height always matches.
 */
function paint(ctx: SKRSContext2D, report: ServiceReport, logo: Image, draw: boolean, boxHeight: number): { height: number; boxHeight: number } {
  const f = report.fields;
  const manual = report.manualFields || [];
  const left = PAD;
  const right = WIDTH - PAD;
  let y = PAD;

  // ---- page header: logo left, "generated" right, 3px brand rule
  const logoH = 38;
  const logoW = (logo.width / logo.height) * logoH;
  if (draw) {
    ctx.drawImage(logo, left, y, logoW, logoH);
    ctx.fillStyle = MUTED;
    ctx.font = `11px ${SANS}`;
    ctx.textAlign = "right";
    ctx.fillText("Service report · generated " + new Date().toLocaleString(), right, y + logoH / 2 + 4);
    ctx.textAlign = "left";
  }
  y += logoH + 12;
  if (draw) { ctx.fillStyle = BRAND; ctx.fillRect(left, y, right - left, 3); }
  y += 3 + 20;

  // ---- the report box
  const boxTop = y;
  if (draw && boxHeight > 0) {
    roundRect(ctx, left, boxTop, right - left, boxHeight, 12);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const inL = left + BOX_X;
  const inR = right - BOX_X;
  y += BOX_Y;

  // report id (left) and status (right)
  if (draw) {
    ctx.fillStyle = BRAND;
    ctx.font = `bold 15px Consolas, monospace`;
    ctx.fillText(report.reportId, inL, y + 15);
    ctx.fillStyle = MUTED;
    ctx.font = `11px ${SANS}`;
    ctx.textAlign = "right";
    ctx.fillText(statusLabel(report.status), inR, y + 15);
    ctx.textAlign = "left";
  }
  y += 22 + 10;

  // sections
  SECTIONS.forEach((section, i) => {
    if (i > 0) y += 16;
    if (draw) {
      ctx.fillStyle = BRAND;
      ctx.font = `bold 11px ${SANS}`;
      setSpacing(ctx, 1);
      ctx.fillText(section.title.toUpperCase(), inL, y + 11);
      setSpacing(ctx, 0);
    }
    y += 16 + 4;
    if (draw) { ctx.fillStyle = GOLD; ctx.fillRect(inL, y, inR - inL, 2); }
    y += 2 + 6;

    for (const [key, label] of section.fields) {
      const value = (f[key] ?? "").trim();
      const valueX = inL + LABEL_W + CELL_X;
      const valueW = inR - CELL_X - valueX;
      ctx.font = `13px ${VALUE}`;
      const isManual = manual.includes(key);
      const lines = value ? wrapLines(ctx, value, valueW - (isManual ? 70 : 0)) : ["—"];
      ctx.font = `600 13px ${SANS}`;
      const labelLines = wrapLines(ctx, label, LABEL_W - CELL_X * 2);
      const rowH = CELL_Y * 2 + Math.max(lines.length, labelLines.length) * LINE_H;
      if (draw) {
        const base = y + CELL_Y + 14;
        ctx.fillStyle = MUTED;
        ctx.font = `600 13px ${SANS}`;
        labelLines.forEach((line, k) => ctx.fillText(line, inL + CELL_X, base + k * LINE_H));
        ctx.font = `13px ${VALUE}`;
        ctx.fillStyle = value ? INK : EMPTY;
        lines.forEach((line, k) => ctx.fillText(line, valueX, base + k * LINE_H));
        if (isManual) {
          const lastW = ctx.measureText(lines[0]).width;
          ctx.fillStyle = MANUAL;
          ctx.font = `bold 10px ${SANS}`;
          setSpacing(ctx, 0.5);
          ctx.fillText("· MANUAL", valueX + lastW + 6, base);
          setSpacing(ctx, 0);
        }
        ctx.fillStyle = LINE;
        ctx.fillRect(inL, y + rowH - 1, inR - inL, 1);
      }
      y += rowH;
    }
  });

  // client feedback
  const fb = report.feedback;
  if (fb) {
    y += 12;
    ctx.font = `13px ${VALUE}`;
    const text = (fb.rating ? fb.rating + "/5" : "—") + (fb.comment ? " — " + fb.comment : "");
    ctx.font = `bold 13px ${SANS}`;
    const lead = "Client feedback: ";
    const leadW = ctx.measureText(lead).width;
    ctx.font = `13px ${VALUE}`;
    const lines = wrapLines(ctx, text, inR - inL - 24 - leadW);
    const h = 20 + lines.length * LINE_H;
    if (draw) {
      roundRect(ctx, inL, y, inR - inL, h, 8);
      ctx.fillStyle = BRAND_SOFT;
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = `bold 13px ${SANS}`;
      ctx.fillText(lead, inL + 12, y + 10 + 14);
      ctx.font = `13px ${VALUE}`;
      lines.forEach((line, k) => ctx.fillText(line, inL + 12 + leadW, y + 10 + 14 + k * LINE_H));
    }
    y += h;
  }

  // safety note
  if (report.safetyIssue) {
    y += 12;
    ctx.font = `600 13px ${VALUE}`;
    const lines = wrapLines(ctx, "Safety issue: " + report.safetyIssue.summary, inR - inL - 24);
    const h = 20 + lines.length * LINE_H;
    if (draw) {
      roundRect(ctx, inL, y, inR - inL, h, 8);
      ctx.fillStyle = SAFETY_BG;
      ctx.fill();
      ctx.fillStyle = SAFETY_INK;
      ctx.font = `600 13px ${VALUE}`;
      lines.forEach((line, k) => ctx.fillText(line, inL + 12, y + 10 + 14 + k * LINE_H));
    }
    y += h;
  }

  // submitted / saved line
  y += 10;
  if (draw) {
    ctx.fillStyle = MUTED;
    ctx.font = `11px ${VALUE}`;
    const foot = "Submitted by " + (report.submittedBy?.name ?? "") + " · " + when(report.submittedAt) + (report.approvedAt ? " · Saved " + when(report.approvedAt) : "");
    ctx.fillText(foot, inL, y + 12);
  }
  y += 16 + BOX_Y;
  const measuredBox = y - boxTop;

  // ---- page footer
  y += 22;
  if (draw) { ctx.fillStyle = LINE; ctx.fillRect(left, y, right - left, 1); }
  y += 12;
  if (draw) {
    ctx.fillStyle = MUTED;
    ctx.font = `10px ${SANS}`;
    setSpacing(ctx, 1);
    ctx.fillText("GITECH Maintenance Office — Lift & Escalators", left, y + 10);
    setSpacing(ctx, 0);
  }
  y += 14 + PAD;
  return { height: Math.ceil(y), boxHeight: measuredBox };
}

export async function reportImage(report: ServiceReport): Promise<Uint8Array> {
  const logo = new Image();
  logo.src = LOGO_PNG;

  // Pass 1: measure.
  const probe = createCanvas(WIDTH, 100).getContext("2d");
  const { height, boxHeight } = paint(probe, report, logo, false, 0);

  // Pass 2: draw on a white page.
  const canvas = createCanvas(WIDTH * SCALE, height * SCALE);
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = "alphabetic";
  paint(ctx, report, logo, true, boxHeight);
  return new Uint8Array(canvas.toBuffer("image/png"));
}
