/**
 * Pure-TypeScript RGBA PNG scorecard generator for Cloudflare Workers & Node.
 * Zero external dependencies — uses built-in Web Streams CompressionStream("deflate").
 */
import type { DetailedPerformanceReport, PerformanceWindowStats } from "./tipsPerformance";

const WIDTH = 1000;
const HEIGHT = 580;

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
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

type RGB = [number, number, number];

function setPixel(buf: Uint8Array, x: number, y: number, r: number, g: number, b: number, a = 255) {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return;
  const idx = (y * WIDTH + x) * 4;
  if (a === 255) {
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = 255;
  } else {
    const alpha = a / 255;
    const inv = 1 - alpha;
    buf[idx] = Math.round(r * alpha + buf[idx] * inv);
    buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
    buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
    buf[idx + 3] = 255;
  }
}

function fillRect(buf: Uint8Array, x: number, y: number, w: number, h: number, color: RGB, alpha = 255) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(WIDTH, Math.ceil(x + w));
  const y1 = Math.min(HEIGHT, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPixel(buf, px, py, color[0], color[1], color[2], alpha);
    }
  }
}

function fillRoundedRect(buf: Uint8Array, x: number, y: number, w: number, h: number, r: number, color: RGB, border?: RGB) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const dx = px < x + r ? x + r - px : px >= x + w - r ? px - (x + w - r - 1) : 0;
      const dy = py < y + r ? y + r - py : py >= y + h - r ? py - (y + h - r - 1) : 0;
      const distSq = dx * dx + dy * dy;
      if (distSq <= r * r) {
        const isBorder =
          border &&
          (px === x || px === x + w - 1 || py === y || py === y + h - 1 || (dx > 0 && dy > 0 && distSq >= (r - 1.5) * (r - 1.5)));
        const c = isBorder ? border : color;
        setPixel(buf, px, py, c[0], c[1], c[2]);
      }
    }
  }
}

function drawText(buf: Uint8Array, text: string, x: number, y: number, scale: number, color: RGB) {
  const upper = text.toUpperCase();
  let cursorX = x;
  const step = 6 * scale;
  for (const ch of upper) {
    const glyph = FONT_5X7[ch] || FONT_5X7[" "];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits[col] === "1") {
          fillRect(buf, cursorX + col * scale, y + row * scale, scale, scale, color);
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
  const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return compressed;
}

function drawStatCard(
  buf: Uint8Array,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  stats: PerformanceWindowStats,
  accent: RGB
) {
  fillRoundedRect(buf, x, y, w, h, 14, [17, 28, 51], [36, 52, 84]);
  fillRect(buf, x + 14, y, w - 28, 4, accent);

  drawText(buf, title, x + 22, y + 24, 2, [148, 163, 184]);

  if (stats.picks === 0) {
    drawText(buf, "PENDING", x + 22, y + 72, 4, [245, 158, 11]);
    drawText(buf, "NO SETTLED PICKS", x + 22, y + 128, 2, [148, 163, 184]);
    drawText(buf, "AWAITING RESULTS", x + 22, y + 168, 2, [100, 116, 139]);
    return;
  }

  const winRateStr = `${stats.pickWinRatePct.toFixed(1)}%`;
  const winColor: RGB = stats.pickWinRatePct >= 50 ? [34, 197, 94] : [245, 158, 11];
  drawText(buf, winRateStr, x + 22, y + 66, 5, winColor);
  drawText(buf, "WIN RATE", x + 22, y + 112, 2, [148, 163, 184]);

  const recordStr = `${stats.wonPicks}W / ${stats.lostPicks}L (${stats.voidPicks}V)`;
  drawText(buf, recordStr, x + 22, y + 150, 2, [241, 245, 249]);

  const unitsStr = `${stats.netUnits >= 0 ? "+" : ""}${stats.netUnits.toFixed(2)}U`;
  const roiStr = `${stats.roiPct >= 0 ? "+" : ""}${stats.roiPct.toFixed(1)}% ROI`;
  const profitColor: RGB = stats.netUnits >= 0 ? [34, 197, 94] : [239, 68, 68];
  drawText(buf, `${unitsStr} | ${roiStr}`, x + 22, y + 184, 2, profitColor);
}

/**
 * Renders a 1000x580 PNG scorecard for the daily performance report.
 */
export async function renderPerformanceScorecardPng(
  report: DetailedPerformanceReport,
  dateStr: string
): Promise<Uint8Array> {
  const buf = new Uint8Array(WIDTH * HEIGHT * 4);

  // Gradient background (#070d1a -> #0f172a)
  for (let y = 0; y < HEIGHT; y++) {
    const t = y / HEIGHT;
    const r = Math.round(7 + t * 8);
    const g = Math.round(13 + t * 10);
    const b = Math.round(26 + t * 16);
    for (let x = 0; x < WIDTH; x++) {
      setPixel(buf, x, y, r, g, b);
    }
  }

  // Top gold accent bar
  fillRect(buf, 0, 0, WIDTH, 6, [245, 158, 11]);

  // Header
  drawText(buf, "FAST X CASH", 42, 34, 3, [251, 191, 36]);
  drawText(buf, "DAILY & MONTHLY PERFORMANCE", 42, 66, 3, [248, 250, 252]);

  // Date pill on top right
  const dateLabel = `${dateStr} SL`;
  const pillW = textWidth(dateLabel, 2) + 32;
  const pillX = WIDTH - 42 - pillW;
  fillRoundedRect(buf, pillX, 40, pillW, 38, 10, [30, 41, 59], [56, 189, 248]);
  drawText(buf, dateLabel, pillX + 16, 52, 2, [125, 211, 252]);

  // Divider
  fillRect(buf, 42, 108, WIDTH - 84, 2, [30, 41, 59]);

  // 3 Stat Cards
  const cardW = 290;
  const cardH = 232;
  const cardY = 132;
  drawStatCard(buf, 42, cardY, cardW, cardH, "TODAY", report.today, [56, 189, 248]);
  drawStatCard(buf, 355, cardY, cardW, cardH, "7-DAY ROLLING", report.days7, [245, 158, 11]);
  drawStatCard(buf, 668, cardY, cardW, cardH, "30-DAY TRACKER", report.days30, [34, 197, 94]);

  // Recent Form bar
  const formY = 392;
  fillRoundedRect(buf, 42, formY, WIDTH - 84, 90, 14, [17, 28, 51], [36, 52, 84]);
  drawText(buf, "RECENT FORM:", 66, formY + 38, 2, [148, 163, 184]);

  const formItems = report.recentForm.slice(0, 10);
  if (formItems.length === 0) {
    drawText(buf, "NO RECENT SETTLED PICKS", 240, formY + 38, 2, [100, 116, 139]);
  } else {
    let badgeX = 240;
    for (const item of formItems) {
      const bg: RGB = item === "W" ? [22, 163, 74] : item === "L" ? [220, 38, 38] : [71, 85, 105];
      fillRoundedRect(buf, badgeX, formY + 24, 44, 42, 8, bg);
      drawText(buf, item, badgeX + 16, formY + 34, 3, [255, 255, 255]);
      badgeX += 56;
    }
  }

  // Footer
  const footerText = "1U FLAT-STAKE SIMULATION | 18+ PLAY RESPONSIBLY | @FAST_XBET_OFFICIAL_TIPS";
  const footerX = Math.max(42, Math.floor((WIDTH - textWidth(footerText, 2)) / 2));
  drawText(buf, footerText, footerX, 520, 2, [100, 116, 139]);

  // Encode PNG scanlines (filter type 0 per row)
  const stride = WIDTH * 4;
  const rawScanlines = new Uint8Array(HEIGHT * (1 + stride));
  for (let y = 0; y < HEIGHT; y++) {
    const rowStart = y * (1 + stride);
    rawScanlines[rowStart] = 0;
    rawScanlines.set(buf.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, WIDTH, false);
  ihdrView.setUint32(4, HEIGHT, false);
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
