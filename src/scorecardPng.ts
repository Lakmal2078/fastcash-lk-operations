/**
 * Pure-TypeScript RGBA PNG sports-analytics scorecard generator for Cloudflare Workers & Node.
 * Zero external dependencies — uses built-in Web Streams CompressionStream("deflate").
 *
 * Brand Palette (FASTCASH LK — SPORTS INTELLIGENCE):
 * - Primary Navy:      #050914
 * - Secondary Surface: #101D2C
 * - Positive Green:    #16A34A
 * - Negative Red:      #DC2626
 * - Pending Amber:     #EAB308
 * - Information Blue:  #28B5FF
 * - Secondary Text:    #A7B6CA
 * - Primary Text:      #FFFFFF
 */
import type { DetailedPerformanceReport, PerformanceWindowStats, ProfitChartPoint } from "./tipsPerformance";
import { BRAND_PALETTE, type RGB } from "./telegram/templates/shared";

export const SCORECARD_WIDTH = 1000;
export const SCORECARD_HEIGHT = 960;

const C_NAVY: RGB = BRAND_PALETTE.primaryNavy.rgb;
const C_SURFACE: RGB = BRAND_PALETTE.secondarySurface.rgb;
const C_SURFACE_ALT: RGB = [23, 37, 54];
const C_BORDER: RGB = [45, 66, 92];
const C_GREEN: RGB = BRAND_PALETTE.positiveGreen.rgb;
const C_RED: RGB = BRAND_PALETTE.negativeRed.rgb;
const C_AMBER: RGB = BRAND_PALETTE.pendingAmber.rgb;
const C_TEAL: RGB = BRAND_PALETTE.infoTeal.rgb;
const C_LIME: RGB = BRAND_PALETTE.brandLime.rgb;
const C_TEXT_SEC: RGB = BRAND_PALETTE.secondaryText.rgb;
const C_TEXT_PRI: RGB = BRAND_PALETTE.primaryText.rgb;
const C_SLATE: RGB = [96, 114, 136];

const FONT_5X7: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00110", "00100", "01000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "@": ["01110", "10001", "10111", "10101", "10111", "10000", "01110"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "·": ["00000", "00000", "00100", "01110", "00100", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function setPixel(buf: Uint8Array, x: number, y: number, color: RGB, alpha = 255) {
  if (x < 0 || x >= SCORECARD_WIDTH || y < 0 || y >= SCORECARD_HEIGHT || alpha <= 0) return;
  const idx = (y * SCORECARD_WIDTH + x) * 4;
  if (alpha >= 255) {
    buf[idx] = color[0];
    buf[idx + 1] = color[1];
    buf[idx + 2] = color[2];
    buf[idx + 3] = 255;
  } else {
    const a = alpha / 255;
    const inv = 1 - a;
    buf[idx] = Math.round(color[0] * a + buf[idx] * inv);
    buf[idx + 1] = Math.round(color[1] * a + buf[idx + 1] * inv);
    buf[idx + 2] = Math.round(color[2] * a + buf[idx + 2] * inv);
    buf[idx + 3] = 255;
  }
}

function fillRect(buf: Uint8Array, x: number, y: number, w: number, h: number, color: RGB, alpha = 255) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(SCORECARD_WIDTH, Math.ceil(x + w));
  const y1 = Math.min(SCORECARD_HEIGHT, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPixel(buf, px, py, color, alpha);
    }
  }
}

function fillRoundedRect(buf: Uint8Array, x: number, y: number, w: number, h: number, r: number, color: RGB, border?: RGB) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.floor(x + w);
  const y1 = Math.floor(y + h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const dx = px < x0 + r ? x0 + r - px : px >= x1 - r ? px - (x1 - r - 1) : 0;
      const dy = py < y0 + r ? y0 + r - py : py >= y1 - r ? py - (y1 - r - 1) : 0;
      const distSq = dx * dx + dy * dy;
      if (distSq <= r * r) {
        const isBorder =
          border &&
          (px === x0 || px === x1 - 1 || py === y0 || py === y1 - 1 || (dx > 0 && dy > 0 && distSq >= (r - 1.5) * (r - 1.5)));
        setPixel(buf, px, py, isBorder ? border : color);
      }
    }
  }
}

function drawCircle(buf: Uint8Array, cx: number, cy: number, radius: number, color: RGB, alpha = 255) {
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const x1 = Math.min(SCORECARD_WIDTH - 1, Math.ceil(cx + radius + 1));
  const y1 = Math.min(SCORECARD_HEIGHT - 1, Math.ceil(cy + radius + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist <= radius - 0.5) {
        setPixel(buf, px, py, color, alpha);
      } else if (dist <= radius + 0.5) {
        const coverage = Math.max(0, Math.min(1, radius + 0.5 - dist));
        setPixel(buf, px, py, color, Math.round(alpha * coverage));
      }
    }
  }
}

function drawThickLine(buf: Uint8Array, x0: number, y0: number, x1: number, y1: number, thickness: number, color: RGB, alpha = 255) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  const half = thickness / 2;
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - half - 1));
  const maxX = Math.min(SCORECARD_WIDTH - 1, Math.ceil(Math.max(x0, x1) + half + 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - half - 1));
  const maxY = Math.min(SCORECARD_HEIGHT - 1, Math.ceil(Math.max(y0, y1) + half + 1));

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      let dist: number;
      if (lenSq === 0) {
        dist = Math.hypot(px - x0, py - y0);
      } else {
        const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq));
        dist = Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
      }
      if (dist <= half - 0.5) {
        setPixel(buf, px, py, color, alpha);
      } else if (dist <= half + 0.5) {
        const cov = Math.max(0, Math.min(1, half + 0.5 - dist));
        setPixel(buf, px, py, color, Math.round(alpha * cov));
      }
    }
  }
}

function drawDashedHLine(buf: Uint8Array, x0: number, x1: number, y: number, color: RGB, alpha = 180, dash = 8, gap = 6) {
  let cx = x0;
  while (cx < x1) {
    const segEnd = Math.min(x1, cx + dash);
    fillRect(buf, cx, y, segEnd - cx, 1, color, alpha);
    cx += dash + gap;
  }
}

function drawText(buf: Uint8Array, text: string, x: number, y: number, scale: number, color: RGB) {
  const upper = text.toUpperCase();
  let cursorX = Math.round(x);
  const step = 6 * scale;
  for (const ch of upper) {
    const glyph = FONT_5X7[ch] || FONT_5X7[" "];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits[col] === "1") {
          fillRect(buf, cursorX + col * scale, Math.round(y) + row * scale, scale, scale, color);
        }
      }
    }
    cursorX += step;
  }
}

function textWidth(text: string, scale: number): number {
  if (!text.length) return 0;
  return (text.length * 6 - 1) * scale;
}

function drawTextRight(buf: Uint8Array, text: string, rightX: number, y: number, scale: number, color: RGB) {
  drawText(buf, text, rightX - textWidth(text, scale), y, scale, color);
}

function drawTextCentered(buf: Uint8Array, text: string, centerX: number, y: number, scale: number, color: RGB) {
  drawText(buf, text, centerX - Math.floor(textWidth(text, scale) / 2), y, scale, color);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)), false);
  return chunk;
}

async function deflateZlib(raw: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate");
  const writer = cs.writable.getWriter();
  await writer.write(new Uint8Array(raw));
  await writer.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

function formatUnitsLabel(val: number, decisive: number): string {
  if (decisive === 0) return "0.00U";
  const rounded = Math.abs(val) < 0.005 ? 0 : val;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}U`;
}

function formatRoiLabel(val: number, decisive: number): string {
  if (decisive === 0) return "N/A";
  const rounded = Math.abs(val) < 0.05 ? 0 : val;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

function formatWinRateLabel(won: number, lost: number): string {
  const decisive = won + lost;
  if (decisive === 0) return "N/A";
  return `${((won / decisive) * 100).toFixed(1)}%`;
}

function drawKpiCard(
  buf: Uint8Array,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  bigValue: string,
  valueColor: RGB,
  subtitle: string,
  accent: RGB
) {
  fillRoundedRect(buf, x, y, w, h, 14, C_SURFACE, C_BORDER);
  fillRect(buf, x + 16, y, w - 32, 4, accent);
  drawText(buf, title, x + 26, y + 22, 2, C_TEXT_SEC);
  drawText(buf, bigValue, x + 26, y + 58, 5, valueColor);
  drawText(buf, subtitle, x + 26, y + 114, 2, C_TEXT_SEC);
}

function drawProfitChart(
  buf: Uint8Array,
  x: number,
  y: number,
  w: number,
  h: number,
  series: ProfitChartPoint[],
  maxDrawdownUnits: number | null | undefined
) {
  fillRoundedRect(buf, x, y, w, h, 14, C_SURFACE, C_BORDER);
  drawText(buf, "CUMULATIVE SIMULATED PROFIT CHART (1U FLAT)", x + 24, y + 20, 2, C_TEXT_PRI);

  // Max Drawdown pill on top right
  const ddText =
    typeof maxDrawdownUnits === "number" && Number.isFinite(maxDrawdownUnits)
      ? `MAX DD: -${Math.abs(maxDrawdownUnits).toFixed(2)}U`
      : "MAX DD: N/A";
  const ddColor: RGB =
    typeof maxDrawdownUnits === "number" && Number.isFinite(maxDrawdownUnits) && maxDrawdownUnits > 0
      ? C_AMBER
      : C_TEXT_SEC;
  const pillW = textWidth(ddText, 2) + 24;
  fillRoundedRect(buf, x + w - 24 - pillW, y + 13, pillW, 28, 8, C_NAVY, C_BORDER);
  drawText(buf, ddText, x + w - 24 - pillW + 12, y + 20, 2, ddColor);

  const plotX = x + 98;
  const plotY = y + 56;
  const plotW = w - 130;
  const plotH = h - 84;

  if (!series || series.length < 2) {
    const emptyX = x + 24;
    const emptyW = w - 48;
    fillRoundedRect(buf, emptyX, plotY, emptyW, plotH, 10, C_NAVY);
    drawTextCentered(buf, "INSUFFICIENT SETTLED HISTORY FOR CHART", emptyX + Math.floor(emptyW / 2), plotY + Math.floor(plotH / 2) - 18, 2, C_TEXT_SEC);
    drawTextCentered(buf, "POPULATES AUTOMATICALLY FROM VERIFIED SETTLEMENTS", emptyX + Math.floor(emptyW / 2), plotY + Math.floor(plotH / 2) + 10, 2, C_SLATE);
    return;
  }

  fillRoundedRect(buf, plotX, plotY, plotW, plotH, 8, C_NAVY);

  // Prepend 0.00u origin so the curve visibly starts from 0u flat baseline
  const values = [0, ...series.map((pt) => (Number.isFinite(pt.cumulativeUnits) ? pt.cumulativeUnits : 0))];
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = Math.max(0.5, rawMax - rawMin);
  const pad = span * 0.18;
  const minVal = Math.min(0, rawMin - pad);
  const maxVal = Math.max(0, rawMax + pad);
  const range = Math.max(0.5, maxVal - minVal);

  const mapY = (v: number) => plotY + plotH - 12 - ((v - minVal) / range) * (plotH - 24);
  const mapX = (i: number) => plotX + 14 + (i / (values.length - 1)) * (plotW - 28);

  const zeroY = Math.round(mapY(0));
  const topY = Math.round(mapY(maxVal));
  const botY = Math.round(mapY(minVal));

  // Gridlines & non-overlapping Y-axis labels
  drawDashedHLine(buf, plotX + 8, plotX + plotW - 8, topY, C_BORDER, 140, 4, 6);
  drawDashedHLine(buf, plotX + 8, plotX + plotW - 8, botY, C_BORDER, 140, 4, 6);
  drawDashedHLine(buf, plotX + 8, plotX + plotW - 8, zeroY, C_TEAL, 160, 8, 5);

  const fmtAxis = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}U`;
  drawTextRight(buf, "0.0U", plotX - 10, zeroY - 6, 2, C_TEAL);
  if (Math.abs(zeroY - topY) >= 22) {
    drawTextRight(buf, fmtAxis(maxVal), plotX - 10, topY - 6, 2, C_TEXT_SEC);
  }
  if (Math.abs(botY - zeroY) >= 22) {
    drawTextRight(buf, fmtAxis(minVal), plotX - 10, botY - 6, 2, C_TEXT_SEC);
  }

  const lastVal = values[values.length - 1];
  const lineColor: RGB = lastVal >= 0 ? C_GREEN : C_RED;

  // Translucent area shading between curve and zero baseline (exclusive right edge avoids 1px seams)
  for (let i = 0; i < values.length - 1; i++) {
    const ax = mapX(i);
    const ay = mapY(values[i]);
    const bx = mapX(i + 1);
    const by = mapY(values[i + 1]);
    const xStart = Math.max(plotX + 2, Math.round(ax));
    const xEnd = Math.min(plotX + plotW - 2, Math.round(bx));
    const isLastSeg = i === values.length - 2;
    for (let px = xStart; isLastSeg ? px <= xEnd : px < xEnd; px++) {
      const t = bx === ax ? 0 : (px - ax) / (bx - ax);
      const cy = ay + t * (by - ay);
      const yTop = Math.min(cy, zeroY);
      const yBot = Math.max(cy, zeroY);
      const fillColor = cy <= zeroY ? C_GREEN : C_RED;
      fillRect(buf, px, yTop, 1, Math.max(1, yBot - yTop), fillColor, 38);
    }
  }

  // Crisp line segments
  for (let i = 0; i < values.length - 1; i++) {
    drawThickLine(buf, mapX(i), mapY(values[i]), mapX(i + 1), mapY(values[i + 1]), 3.2, lineColor, 255);
  }

  // Start & end markers
  drawCircle(buf, mapX(0), mapY(values[0]), 4.5, C_TEAL, 255);
  const endX = mapX(values.length - 1);
  const endY = mapY(lastVal);
  drawCircle(buf, endX, endY, 6, lineColor, 255);
  drawCircle(buf, endX, endY, 3, C_TEXT_PRI, 255);

  // Sample count & final units footer inside plot
  const countLabel = `${series.length} SETTLED PICKS`;
  drawText(buf, countLabel, plotX + 12, plotY + plotH + 8, 2, C_SLATE);
  const endLabel = `END: ${lastVal >= 0 ? "+" : ""}${lastVal.toFixed(2)}U`;
  drawTextRight(buf, endLabel, plotX + plotW - 4, plotY + plotH + 8, 2, lineColor);
}

/**
 * Renders a 1000x960 FASTCASH LK Sports Intelligence PNG scorecard.
 */
export async function renderPerformanceScorecardPng(
  report: DetailedPerformanceReport,
  dateStr: string
): Promise<Uint8Array> {
  const buf = new Uint8Array(SCORECARD_WIDTH * SCORECARD_HEIGHT * 4);

  // Solid Primary Navy (#101D2C) with subtle top-to-bottom depth
  for (let y = 0; y < SCORECARD_HEIGHT; y++) {
    const t = y / SCORECARD_HEIGHT;
    const r = Math.max(0, Math.round(C_NAVY[0] - t * 4));
    const g = Math.max(0, Math.round(C_NAVY[1] - t * 5));
    const b = Math.max(0, Math.round(C_NAVY[2] - t * 6));
    for (let x = 0; x < SCORECARD_WIDTH; x++) {
      setPixel(buf, x, y, [r, g, b]);
    }
  }

  // Top Teal Accent Bar (#5EEAD4)
  fillRect(buf, 0, 0, SCORECARD_WIDTH, 6, C_TEAL);

  // ── 1. HEADER ────────────────────────────────────────────────────────────
  drawText(buf, "FAST", 42, 30, 4, C_TEAL);
  drawText(buf, "X", 42 + 5 * 24, 30, 4, C_LIME);
  drawText(buf, "CASH", 42 + 7 * 24, 30, 4, C_TEAL);
  const brandEndX = 42 + textWidth("FAST X CASH", 4) + 18;
  drawText(buf, "/ SPORTS INTELLIGENCE", brandEndX, 42, 2, C_TEAL);
  drawText(buf, "PERFORMANCE REPORT", 42, 74, 3, C_TEXT_SEC);

  const dateLabel = `${dateStr} SL`;
  const pillW = textWidth(dateLabel, 2) + 32;
  const pillX = SCORECARD_WIDTH - 42 - pillW;
  fillRoundedRect(buf, pillX, 38, pillW, 40, 10, C_SURFACE, C_TEAL);
  drawText(buf, dateLabel, pillX + 16, 51, 2, C_TEAL);

  fillRect(buf, 42, 118, SCORECARD_WIDTH - 84, 2, C_BORDER);

  // ── 2. TOP 2 KPI CARDS (30-DAY WIN RATE & 30-DAY SIMULATED ROI) ──────────
  const d30 = report.days30;
  const d30Decisive = d30.wonPicks + d30.lostPicks;
  const d30WinStr = formatWinRateLabel(d30.wonPicks, d30.lostPicks);
  const d30WinColor: RGB = d30Decisive === 0 ? C_AMBER : d30.pickWinRatePct >= 50 ? C_GREEN : C_AMBER;
  const d30WinSub =
    d30Decisive > 0
      ? `${d30.wonPicks}W / ${d30.lostPicks}L (${d30.voidPicks}V, ${d30.pendingPicks}P)`
      : "AWAITING SETTLED PICKS";

  const d30RoiStr = formatRoiLabel(d30.roiPct, d30Decisive);
  const d30RoiColor: RGB = d30Decisive === 0 ? C_AMBER : d30.roiPct >= 0 ? C_GREEN : C_RED;
  const d30RoiSub =
    d30Decisive > 0
      ? `SIMULATED NET: ${formatUnitsLabel(d30.netUnits, d30Decisive)} (1U FLAT)`
      : "SIMULATED 1U FLAT STAKE";

  const kpiW = 446;
  const kpiH = 148;
  const kpiY = 138;
  drawKpiCard(buf, 42, kpiY, kpiW, kpiH, "30-DAY WIN RATE", d30WinStr, d30WinColor, d30WinSub, C_TEAL);
  drawKpiCard(buf, 512, kpiY, kpiW, kpiH, "30-DAY SIMULATED ROI", d30RoiStr, d30RoiColor, d30RoiSub, d30RoiColor);

  // ── 3. PERIOD BREAKDOWN TABLE (TODAY, 7 DAYS, 30 DAYS, MONTH) ────────────
  const tableX = 42;
  const tableY = 306;
  const tableW = SCORECARD_WIDTH - 84;
  const tableH = 224;
  fillRoundedRect(buf, tableX, tableY, tableW, tableH, 14, C_SURFACE, C_BORDER);

  // Table header bar
  fillRect(buf, tableX + 2, tableY + 2, tableW - 4, 42, C_SURFACE_ALT);
  fillRect(buf, tableX + 2, tableY + 44, tableW - 4, 1, C_BORDER);

  const colPeriod = tableX + 26;
  const colRecord = tableX + 210;
  const colWin = tableX + 490;
  const colNet = tableX + 675;
  const colRoiRight = tableX + tableW - 26;

  drawText(buf, "PERIOD", colPeriod, tableY + 17, 2, C_TEAL);
  drawText(buf, "W / L / V / P", colRecord, tableY + 17, 2, C_TEAL);
  drawText(buf, "WIN RATE", colWin, tableY + 17, 2, C_TEAL);
  drawText(buf, "SIM NET", colNet, tableY + 17, 2, C_TEAL);
  drawTextRight(buf, "SIM ROI", colRoiRight, tableY + 17, 2, C_TEAL);

  const monthStats: PerformanceWindowStats = report.monthToDate ?? {
    ...report.days30,
    label: "Month",
  };

  const rows: Array<{ label: string; stats: PerformanceWindowStats }> = [
    { label: "TODAY", stats: report.today },
    { label: "7 DAYS", stats: report.days7 },
    { label: "30 DAYS", stats: report.days30 },
    { label: "MONTH (MTD)", stats: monthStats },
  ];

  rows.forEach((row, idx) => {
    const ry = tableY + 58 + idx * 42;
    if (idx > 0) {
      fillRect(buf, tableX + 20, ry - 12, tableW - 40, 1, C_BORDER, 150);
    }
    const s = row.stats;
    const decisive = s.wonPicks + s.lostPicks;
    const recStr = `${s.wonPicks}W / ${s.lostPicks}L / ${s.voidPicks}V / ${s.pendingPicks}P`;
    const winStr = formatWinRateLabel(s.wonPicks, s.lostPicks);
    const netStr = formatUnitsLabel(s.netUnits, decisive);
    const roiStr = formatRoiLabel(s.roiPct, decisive);

    const winColor: RGB = decisive === 0 ? C_TEXT_SEC : s.pickWinRatePct >= 50 ? C_GREEN : C_AMBER;
    const profitColor: RGB = decisive === 0 ? C_TEXT_SEC : s.netUnits >= 0 ? C_GREEN : C_RED;

    drawText(buf, row.label, colPeriod, ry, 2, C_TEXT_PRI);
    drawText(buf, recStr, colRecord, ry, 2, C_TEXT_SEC);
    drawText(buf, winStr, colWin, ry, 2, winColor);
    drawText(buf, netStr, colNet, ry, 2, profitColor);
    drawTextRight(buf, roiStr, colRoiRight, ry, 2, profitColor);
  });

  // ── 4. CUMULATIVE SIMULATED PROFIT CHART ─────────────────────────────────
  drawProfitChart(
    buf,
    42,
    550,
    SCORECARD_WIDTH - 84,
    210,
    report.profitSeries ?? [],
    report.maxDrawdownUnits
  );

  // ── 5. RECENT FORM STRIP ─────────────────────────────────────────────────
  const formY = 780;
  fillRoundedRect(buf, 42, formY, SCORECARD_WIDTH - 84, 84, 14, C_SURFACE, C_BORDER);
  drawText(buf, "RECENT FORM", 68, formY + 35, 2, C_TEXT_SEC);

  const formItems = report.recentForm.slice(0, 10);
  if (formItems.length === 0) {
    drawText(buf, "NO SETTLED PICKS YET", 260, formY + 35, 2, C_SLATE);
  } else {
    let badgeX = 250;
    for (const item of formItems) {
      const bg: RGB = item === "W" ? C_GREEN : item === "L" ? C_RED : C_SLATE;
      fillRoundedRect(buf, badgeX, formY + 20, 48, 44, 10, bg);
      drawTextCentered(buf, item, badgeX + 24, formY + 31, 3, C_TEXT_PRI);
      badgeX += 60;
    }
  }

  // ── 6. FOOTER & DISCLOSURES ──────────────────────────────────────────────
  drawTextCentered(
    buf,
    "1U FLAT-STAKE SIMULATION | 18+ RESPONSIBLE GAMBLING",
    SCORECARD_WIDTH / 2,
    888,
    2,
    C_TEXT_SEC
  );
  drawTextCentered(
    buf,
    "PAST RESULTS DO NOT GUARANTEE FUTURE OUTCOMES",
    SCORECARD_WIDTH / 2,
    916,
    2,
    C_SLATE
  );

  // Encode PNG scanlines (filter type 0 per row)
  const stride = SCORECARD_WIDTH * 4;
  const rawScanlines = new Uint8Array(SCORECARD_HEIGHT * (1 + stride));
  for (let y = 0; y < SCORECARD_HEIGHT; y++) {
    const rowStart = y * (1 + stride);
    rawScanlines[rowStart] = 0;
    rawScanlines.set(buf.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, SCORECARD_WIDTH, false);
  ihdrView.setUint32(4, SCORECARD_HEIGHT, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = await deflateZlib(rawScanlines);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makeChunk("IHDR", ihdr);
  const idatChunk = makeChunk("IDAT", idat);
  const iendChunk = makeChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let pos = 0;
  for (const part of [sig, ihdrChunk, idatChunk, iendChunk]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}
