import { readFile } from "node:fs/promises";

export const identity = JSON.parse(await readFile(new URL("../src/brandIdentity.json", import.meta.url), "utf8"));
const c = identity.colors;
const font = "'Noto Sans','DejaVu Sans',sans-serif";
const sinhalaFont = "'Noto Sans Sinhala','Noto Sans Tamil','Noto Sans',sans-serif";

const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const label = (x, y, value, size = 24, { fill = c.white, weight = 600, anchor = "start", family = font, tracking = 0 } = {}) =>
  `<text x="${x}" y="${y}" fill="${fill}" font-family="${family}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${tracking}">${esc(value)}</text>`;

function lockup(x, y, size, anchor = "start") {
  return `<text x="${x}" y="${y}" fill="${c.white}" font-family="${font}" font-size="${size}" font-weight="900" font-style="italic" xml:space="preserve" text-anchor="${anchor}" letter-spacing="-1"><tspan fill="#94DFFF">FAST</tspan><tspan fill="${c.lime}"> X </tspan><tspan fill="#94DFFF">CASH</tspan></text>`;
}

function logo(x, y, size, logoUri) {
  const id = `logo-${x}-${y}-${size}`;
  return `<g><defs><clipPath id="${id}"><circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2}"/></clipPath></defs><circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2 + 3}" fill="${c.background}" stroke="url(#edge)" stroke-width="2"/><image href="${logoUri}" x="${x}" y="${y}" width="${size}" height="${size}" clip-path="url(#${id})"/></g>`;
}

function scene(width, height, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="base" x2="1" y2="1"><stop stop-color="${c.background}"/><stop offset=".58" stop-color="#0B1729"/><stop offset="1" stop-color="${c.background}"/></linearGradient>
    <linearGradient id="edge"><stop stop-color="${c.blue}"/><stop offset="1" stop-color="${c.lime}"/></linearGradient>
    <linearGradient id="trail" x2="1" y2="0.65"><stop stop-color="${c.blue}" stop-opacity="0"/><stop offset=".55" stop-color="${c.blue}" stop-opacity=".8"/><stop offset="1" stop-color="${c.lime}" stop-opacity=".85"/></linearGradient>
    <radialGradient id="blueGlow"><stop stop-color="${c.blue}" stop-opacity=".20"/><stop offset="1" stop-color="${c.blue}" stop-opacity="0"/></radialGradient>
    <radialGradient id="limeGlow"><stop stop-color="${c.lime}" stop-opacity=".13"/><stop offset="1" stop-color="${c.lime}" stop-opacity="0"/></radialGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M0 48V0H48" stroke="#B7D5F0" stroke-opacity=".045" fill="none"/></pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#base)"/>
  <rect width="${width}" height="${height}" fill="url(#grid)"/>
  <ellipse cx="${width * .8}" cy="${height * .36}" rx="${width * .43}" ry="${height * .8}" fill="url(#blueGlow)"/>
  <ellipse cx="${width * .95}" cy="${height * .84}" rx="${width * .36}" ry="${height * .62}" fill="url(#limeGlow)"/>
  <path d="M${width * .60} ${height + 12} L${width + 18} ${height * .29} M${width * .67} ${height + 12} L${width + 18} ${height * .38}" stroke="url(#trail)" stroke-width="2" fill="none" opacity=".60"/>
  <rect width="${width}" height="5" fill="url(#edge)"/>
  ${body}
</svg>`;
}

function orbit(cx, cy, radius) {
  return `<g fill="none"><circle cx="${cx}" cy="${cy}" r="${radius}" stroke="${c.blue}" opacity=".22" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${radius + 24}" stroke="${c.lime}" opacity=".17" stroke-width="1.5" stroke-dasharray="7 14"/><path d="M${cx-radius} ${cy}H${cx-radius-29}M${cx+radius} ${cy}H${cx+radius+29}" stroke="${c.blue}" opacity=".5" stroke-width="2"/></g>`;
}

export function ogBanner(logoUri) {
  return scene(1200, 630, `
    ${logo(58, 45, 62, logoUri)}
    ${lockup(137, 86, 36)}
    ${label(137, 109, "SRI LANKA  /  TELEGRAM", 14, { fill: c.muted, tracking: 2 })}
    ${label(1140, 84, "සිංහල  •  English  •  தமிழ்", 19, { fill: c.muted, anchor: "end", family: sinhalaFont })}
    <path d="M60 142H1140" stroke="#425877" stroke-opacity=".6"/>
    ${label(60, 197, "දිනපතා නොමිලේ", 33, { fill: c.lime, weight: 800, family: sinhalaFont })}
    ${label(56, 276, "Sports Tips", 82, { weight: 900, tracking: -3 })}
    ${label(60, 336, "& Telegram Cash Desk", 38, { weight: 700, fill: "#94DFFF" })}
    ${label(60, 393, "Live scores  •  Best odds  •  ROI tracker", 24, { fill: c.muted })}
    <rect x="60" y="424" width="495" height="64" rx="13" fill="${c.surface}" stroke="${c.lime}" stroke-opacity=".6"/>
    ${label(81, 451, "08:00  /  12:00  /  18:00", 24, { fill: c.lime, weight: 800 })}
    ${label(82, 474, "දිනකට 3 වතාවක්  ·  SL Time", 15, { fill: c.muted, family: sinhalaFont })}
    ${orbit(940, 322, 174)}
    ${logo(792, 174, 296, logoUri)}
    ${label(940, 520, "100% FREE SPORTS TIPS", 19, { fill: c.lime, weight: 800, anchor: "middle", tracking: 1 })}
    <path d="M60 549H1140" stroke="#425877" stroke-opacity=".6"/>
    ${label(60, 583, "Telegram bot  •  No VIP fee", 20, { fill: c.white, weight: 700 })}
    ${label(1140, 581, "18+  •  Results and profits are not guaranteed.", 15, { fill: c.muted, anchor: "end" })}
  `);
}

export function socialCover(width, height, logoUri) {
  // The middle 76% of the cover is the safe zone for platform cropping.
  const center = width / 2, cy = height * .43, size = height * .47;
  const left = center - height * .67;
  const textX = left + size + height * .08;
  return scene(width, height, `
    ${orbit(left + size / 2, cy, size / 2 + height * .035)}
    ${logo(left, cy-size/2, size, logoUri)}
    ${label(textX, cy-height*.105, "SRI LANKA  /  TELEGRAM", height*.035, { fill: c.muted, weight: 800, tracking: 2 })}
    ${lockup(textX, cy+height*.025, height*.108)}
    ${label(textX, cy+height*.105, "Sports tips & Telegram Cash Desk", height*.041, { weight: 700 })}
    ${label(textX, cy+height*.17, "සිංහල  •  English  •  தமிழ்", height*.032, { fill: c.muted, family: sinhalaFont })}
    <path d="M${width*.12} ${height*.82}H${width*.88}" stroke="#425877" stroke-opacity=".6"/>
    ${label(center, height*.89, "18+  •  Play responsibly  •  Results and profits are not guaranteed.", height*.030, { fill: c.muted, anchor: "middle" })}
  `);
}

const graphics = [
  ["01-hero-telegram-bot", "TELEGRAM COMPANION", "Sports previews & guided support", '<path d="M-110 -35L120 -115L46 125L-18 40L-65 83L-55 13Z" fill="url(#edge)"/><path d="M-55 13L78 -77L-18 40" stroke="#071325" stroke-width="9" stroke-linejoin="round" fill="none"/>'],
  ["02-free-tips-sports", "SPORTS PREVIEWS", "Match analysis & live scores", '<path d="M-100 80H110M-100 80V-85M-77 42L-21 -11L27 13L99 -63" fill="none" stroke="url(#edge)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><circle cx="99" cy="-63" r="12" fill="#7CFF2B"/>'],
  ["03-deposit-withdraw", "PAYMENT GUIDANCE", "Local payment support", '<path d="M0 -121L108 -76V10Q108 94 0 129Q-108 94 -108 10V-76Z" fill="#14293C" stroke="url(#edge)" stroke-width="7"/><text x="0" y="23" text-anchor="middle" fill="#7CFF2B" font-family="Noto Sans,sans-serif" font-size="66" font-weight="900">LKR</text>'],
  ["04-telegram-bot-ui", "TELEGRAM BOT", "Guided actions & notifications", '<rect x="-79" y="-133" width="158" height="266" rx="23" fill="#111F34" stroke="url(#edge)" stroke-width="7"/><rect x="-56" y="-81" width="82" height="29" rx="10" fill="#28B5FF"/><rect x="-15" y="-30" width="71" height="29" rx="10" fill="#7CFF2B"/><rect x="-56" y="22" width="86" height="29" rx="10" fill="#28B5FF"/><path d="M-30 100H30" stroke="#A7B6CA" stroke-width="6" stroke-linecap="round"/>'],
  ["06-security-support", "SECURITY & SUPPORT", "Account safety & assistance", '<rect x="-101" y="-24" width="202" height="151" rx="22" fill="#14293C" stroke="url(#edge)" stroke-width="7"/><path d="M-65 -24V-67A65 65 0 0 1 65 -67V-24" fill="none" stroke="#28B5FF" stroke-width="9"/><circle cy="35" r="13" fill="#7CFF2B"/><path d="M0 45V76" stroke="#7CFF2B" stroke-width="8" stroke-linecap="round"/>']
];

export function telegramGraphics(logoUri) {
  return graphics.map(([filename, title, subtitle, icon]) => ({
    filename,
    svg: scene(1600, 900, `
      ${logo(72, 60, 92, logoUri)}
      ${lockup(185, 115, 48)}
      ${label(187, 143, "SRI LANKA  /  TELEGRAM", 17, { fill: c.muted, tracking: 2 })}
      ${orbit(800, 410, 182)}
      <g transform="translate(800 410)">${icon}</g>
      ${label(800, 688, title, 54, { anchor: "middle", weight: 900, tracking: -1 })}
      ${label(800, 741, subtitle, 28, { anchor: "middle", fill: c.muted })}
    `)
  }));
}

export const manifest = {
  name: identity.name + " 🇱🇰",
  short_name: identity.name,
  description: "Telegram-first sports previews, guided support and multilingual assistance",
  start_url: "/?source=pwa",
  display: "standalone",
  background_color: c.background,
  theme_color: c.background,
  icons: [
    { src: "/favicon.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
  ]
};
