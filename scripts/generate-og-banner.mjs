import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const logoBuf = await sharp(path.join(root, "public/brand/fastxcash-logo.png"))
  .resize(160, 160)
  .png()
  .toBuffer();
const logoUri = `data:image/png;base64,${logoBuf.toString("base64")}`;

const html = `<!doctype html>
<html lang="si">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #050914;
    font-family: "Noto Sans Sinhala", "Noto Sans Tamil UI", "Noto Sans", system-ui, -apple-system, sans-serif;
    color: #ffffff;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative;
    width: 1200px;
    height: 630px;
    background:
      radial-gradient(680px 420px at 14% 12%, rgba(0, 180, 248, 0.22), transparent 65%),
      radial-gradient(640px 420px at 88% 88%, rgba(124, 255, 43, 0.17), transparent 65%),
      radial-gradient(420px 300px at 88% 12%, rgba(124, 255, 43, 0.10), transparent 60%),
      linear-gradient(145deg, #040812 0%, #071224 55%, #050b16 100%);
    padding: 28px 42px 24px 42px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .bg-svg {
    position: absolute;
    inset: 0;
    width: 1200px;
    height: 630px;
    pointer-events: none;
    z-index: 0;
  }
  .header, .card-wrap, .footer {
    position: relative;
    z-index: 2;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-logo {
    width: 58px;
    height: 58px;
    border-radius: 50%;
    overflow: hidden;
    box-shadow: 0 0 22px rgba(0, 195, 255, 0.5), 0 0 8px rgba(124, 255, 43, 0.35);
    border: 1.5px solid rgba(56, 189, 248, 0.55);
    background: #050914;
    flex-shrink: 0;
  }
  .brand-logo img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
  }
  .brand-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .wordmark {
    font-size: 28px;
    font-weight: 900;
    font-style: italic;
    letter-spacing: 0.8px;
    line-height: 1;
  }
  .wordmark .blue {
    background: linear-gradient(180deg, #9be7ff 0%, #28b5ff 55%, #0d7de0 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 0 10px rgba(40, 181, 255, 0.45));
  }
  .wordmark .green {
    color: #7cff2b;
    filter: drop-shadow(0 0 12px rgba(124, 255, 43, 0.65));
    padding: 0 1px;
  }
  .brand-sub {
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 2.4px;
    color: #93a7c4;
    text-transform: uppercase;
  }
  .top-pill {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 9px 20px;
    border-radius: 999px;
    background: rgba(12, 34, 24, 0.72);
    border: 1.5px solid rgba(124, 255, 43, 0.52);
    box-shadow: 0 0 18px rgba(124, 255, 43, 0.18), inset 0 0 12px rgba(124, 255, 43, 0.08);
    font-size: 14px;
    font-weight: 800;
    letter-spacing: 1px;
    color: #9bff5c;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #7cff2b;
    box-shadow: 0 0 8px #7cff2b;
    display: inline-block;
    flex-shrink: 0;
  }
  .card-wrap {
    padding: 1.5px;
    border-radius: 22px;
    background: linear-gradient(135deg, rgba(40, 181, 255, 0.78) 0%, rgba(30, 120, 190, 0.35) 45%, rgba(124, 255, 43, 0.78) 100%);
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55), 0 0 28px rgba(0, 180, 248, 0.12);
  }
  .card {
    background: linear-gradient(160deg, rgba(10, 22, 42, 0.94) 0%, rgba(7, 15, 30, 0.96) 100%);
    border-radius: 20.5px;
    padding: 26px 32px;
    display: grid;
    grid-template-columns: 1.05fr 0.95fr;
    gap: 28px;
    align-items: center;
  }
  .left {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 13px;
  }
  .tag-pill {
    display: inline-flex;
    align-items: center;
    padding: 5px 14px;
    border-radius: 999px;
    background: rgba(18, 43, 76, 0.85);
    border: 1px solid rgba(56, 189, 248, 0.42);
    font-size: 13px;
    font-weight: 700;
    color: #8ad8ff;
    letter-spacing: 0.3px;
  }
  .headline {
    font-size: 36px;
    font-weight: 800;
    line-height: 1.24;
    color: #ffffff;
    letter-spacing: -0.2px;
  }
  .headline .accent {
    color: #7cff2b;
    text-shadow: 0 0 18px rgba(124, 255, 43, 0.3);
  }
  .free-badge {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 9px 18px;
    border-radius: 13px;
    background: linear-gradient(90deg, rgba(24, 58, 30, 0.82) 0%, rgba(15, 40, 28, 0.72) 100%);
    border: 1.5px solid rgba(124, 255, 43, 0.55);
    box-shadow: 0 0 16px rgba(124, 255, 43, 0.14);
    font-size: 19px;
    font-weight: 800;
    color: #8cff45;
  }
  .check-circle {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #7cff2b;
    color: #050914;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    font-weight: 900;
    flex-shrink: 0;
  }
  .desc {
    font-size: 15px;
    line-height: 1.5;
    color: #c7d6ea;
    font-weight: 400;
  }
  .desc strong {
    color: #ffffff;
    font-weight: 700;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }
  .feat {
    background: linear-gradient(155deg, rgba(16, 32, 58, 0.88) 0%, rgba(11, 23, 44, 0.92) 100%);
    border: 1px solid rgba(72, 128, 196, 0.34);
    border-radius: 14px;
    padding: 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  }
  .feat-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15.5px;
    font-weight: 800;
    color: #ffffff;
    line-height: 1.25;
  }
  .feat-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #7cff2b;
    box-shadow: 0 0 6px #7cff2b;
    flex-shrink: 0;
  }
  .feat-sub {
    font-size: 13px;
    color: #9cb2cf;
    line-height: 1.35;
    font-weight: 500;
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
  }
  .cta-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 11px;
    padding: 13px 28px;
    border-radius: 14px;
    background: linear-gradient(90deg, #1ea3ff 0%, #38cf98 52%, #7cff2b 100%);
    box-shadow: 0 8px 26px rgba(30, 163, 255, 0.32), 0 0 20px rgba(124, 255, 43, 0.22);
    font-size: 18px;
    font-weight: 800;
    color: #04101c;
    letter-spacing: 0.1px;
    white-space: nowrap;
  }
  .tg-ico {
    width: 21px;
    height: 21px;
    flex-shrink: 0;
  }
  .trust {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 5px;
  }
  .trust-row {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    font-weight: 600;
    color: #d6e3f5;
  }
  .trust-note {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: #8ea4c2;
  }
  .badge-18 {
    padding: 1px 7px;
    border-radius: 5px;
    border: 1px solid rgba(248, 113, 113, 0.55);
    background: rgba(127, 29, 29, 0.35);
    color: #fca5a5;
    font-weight: 800;
    font-size: 11px;
  }
</style>
</head>
<body>
  <div class="canvas">
    <svg class="bg-svg" viewBox="0 0 1200 630" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="streak1" x1="0" y1="220" x2="340" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#00b4f8" stop-opacity="0" />
          <stop offset="50%" stop-color="#00b4f8" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#7cff2b" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="streak2" x1="860" y1="630" x2="1200" y2="380" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#00b4f8" stop-opacity="0" />
          <stop offset="50%" stop-color="#7cff2b" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#00b4f8" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="M-40 240 C 80 140, 170 80, 360 -20" stroke="url(#streak1)" stroke-width="2.5" />
      <path d="M-40 275 C 95 165, 200 105, 420 -10" stroke="url(#streak1)" stroke-width="1.2" opacity="0.7" />
      <path d="M840 650 C 980 540, 1080 480, 1240 360" stroke="url(#streak2)" stroke-width="2.5" />
      <path d="M900 660 C 1020 560, 1110 510, 1250 400" stroke="url(#streak2)" stroke-width="1.2" opacity="0.7" />
    </svg>

    <div class="header">
      <div class="brand">
        <div class="brand-logo"><img src="${logoUri}" alt="Fast X Cash" /></div>
        <div class="brand-text">
          <div class="wordmark"><span class="blue">FAST</span><span class="green">X</span><span class="blue">CASH</span></div>
          <div class="brand-sub">SRI LANKA &bull; TELEGRAM SPORTS BOT</div>
        </div>
      </div>
      <div class="top-pill"><span class="dot"></span> 100% FREE &bull; 24/7 BOT</div>
    </div>

    <div class="card-wrap">
      <div class="card">
        <div class="left">
          <div class="tag-pill">⚡ Fast X Cash Sri Lanka</div>
          <div class="headline">
            දිනපතා <span class="accent">Free Sports Tips</span><br/>
            &amp; Telegram Cash Desk
          </div>
          <div class="free-badge">
            <span class="check-circle">✓</span>
            <span>100% නොමිලේ &bull; VIP Fee නැත</span>
          </div>
          <div class="desc">
            <strong>Fast X Cash</strong> Telegram Bot හා Channel හරහා Free Sports Tips, Live Scores, Best Odds සහ ROI Tracker කිසිදු ගාස්තුවකින් තොරව ලබා ගත හැකිය.
          </div>
        </div>

        <div class="grid">
          <div class="feat">
            <div class="feat-title"><span class="feat-dot"></span>08:00 &bull; 12:00 &bull; 18:00</div>
            <div class="feat-sub">දිනකට 3 වතාවක් (SL Time)</div>
          </div>
          <div class="feat">
            <div class="feat-title"><span class="feat-dot"></span>ක්‍රීඩා 6ක් ආවරණය</div>
            <div class="feat-sub">Cricket, Football, MMA, Tennis+</div>
          </div>
          <div class="feat">
            <div class="feat-title"><span class="feat-dot"></span>Public /roi Tracker</div>
            <div class="feat-sub">රාත්‍රී 23:37 SL WIN/LOST Recap</div>
          </div>
          <div class="feat">
            <div class="feat-title"><span class="feat-dot"></span>භාෂා 3න්ම සහාය</div>
            <div class="feat-sub">සිංහල &bull; English &bull; தமிழ்</div>
          </div>
        </div>
      </div>
    </div>

    <div class="footer">
      <div class="cta-btn">
        <svg class="tg-ico" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21.93 3.24a1.2 1.2 0 0 0-1.26-.17L2.68 10.22a1.15 1.15 0 0 0 .08 2.16l4.47 1.48 1.72 5.26a1.1 1.1 0 0 0 1.84.42l2.63-2.61 4.42 3.27a1.2 1.2 0 0 0 1.88-.72l2.63-14.9a1.2 1.2 0 0 0-.42-1.34ZM9.74 14.5l-.68 2.86-.98-3.04 9.54-6.9-7.88 7.08Z"/>
        </svg>
        <span>Fast X Cash Telegram Bot විවෘත කරන්න</span>
      </div>
      <div class="trust">
        <div class="trust-row">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7cff2b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span>Password, PIN හෝ OTP කිසිවිටෙකත් අවශ්‍ය නැත</span>
        </div>
        <div class="trust-note">
          <span class="badge-18">18+</span>
          <span>වගකීමෙන් ක්‍රීඩා කරන්න &bull; ක්‍රීඩා ප්‍රතිඵල හෝ ලාභ සහතික නොකෙරේ</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fastxcash-og-"));
const htmlPath = path.join(tmpDir, "og-banner.html");
const rawPng = path.join(tmpDir, "og-banner-raw.png");
const outPng = path.join(root, "public/brand/fastxcash-og-banner.png");

fs.writeFileSync(htmlPath, html, "utf8");

execFileSync("google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--disable-dev-shm-usage",
  "--hide-scrollbars",
  "--force-device-scale-factor=2",
  "--window-size=1200,630",
  `--screenshot=${rawPng}`,
  `file://${htmlPath}`,
]);

await sharp(rawPng)
  .resize(1200, 630, { fit: "cover" })
  .png({ compressionLevel: 9 })
  .toFile(outPng);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log("Generated", outPng);
