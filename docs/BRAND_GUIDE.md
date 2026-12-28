# Fast X Cash brand guide

## Identity

The existing electric-blue lightning and lime-dollar logo is the master mark.
Keep the master artwork at `public/brand/fastxcash-logo.png`. Do not redraw,
stretch, recolor or crop the logo to fit a different aspect ratio.

The shared identity lives in `src/brandIdentity.json`. Use the brand name
**Fast X Cash** in normal text and **FAST X CASH** for uppercase wordmarks.
Use the italic blue FAST / lime X / blue CASH lockup in marketing graphics.

| Token | Color | Use |
| --- | --- | --- |
| Background | `#050914` | Dark navy base |
| Surface | `#101D2C` | Cards and panels |
| Surface alt | `#17283B` | Secondary surfaces |
| Electric blue | `#28B5FF` | Brand accent |
| Neon lime | `#7CFF2B` | X and emphasis |
| White | `#FFFFFF` | Main text |
| Muted | `#A7B6CA` | Secondary text |
| Positive | `#16A34A` | Positive result state |
| Negative | `#DC2626` | Negative result state |
| Pending | `#EAB308` | Pending state |

Use Noto Sans, Noto Sans Sinhala and Noto Sans Tamil for multilingual artwork.
Do not use a color alone to communicate a status. The original master logo
is retained; all output artwork, including small icons, derives from it.

## Asset inventory

| Asset | Dimensions | Usage |
| --- | --- | --- |
| `public/brand/fastxcash-logo.png` | Square master artwork | Official logo / upload source |
| `public/favicon-64.png` | 64 × 64 | Small favicon, website and mini app |
| `public/favicon.png` | 192 × 192 | Favicon, Apple touch icon, PWA |
| `public/brand/icon-512.png` | 512 × 512 | App icon, Telegram profile photo |
| `public/brand/icon-maskable-512.png` | 512 × 512 | Maskable PWA icon |
| `public/brand/fastxcash-og-banner.png` | 1200 × 630 | OG master |
| `public/og-image.jpg` | 1200 × 630 | JPEG social sharing preview |
| `public/brand/FastXCash_Facebook_cover.jpg` | 1640 × 624 | Facebook cover |
| `public/brand/FastXCash_WhatsApp_cover.jpg` | 1280 × 720 | WhatsApp/social cover |
| `public/bot-description-640x360.jpg` | 640 × 360 | Telegram BotFather description photo |
| `public/assets/telegram/*.jpg, *.webp` | 1600 × 900 each | Five landing-page supporting graphics |

Generated TypeScript modules contain matching Worker fallback images for
favicon, bot description, and OG routes. The generated SVG OG route uses the
same composition as the PNG and JPEG; it does not contain independent
performance or user-count claims.

## Regenerate and validate

Install the locked project dependencies with `npm ci` on a supported Node.js
version. Install the three Noto Sans font families above in the rendering
environment before generating; the renderer uses the system font configuration.

```sh
npm run brand:generate
npm run brand:check
```

The legacy `scripts/generate-og-banner.mjs` and
`scripts/generate-telegram-graphics.mjs` entry points also regenerate the full
set. Make design changes in `scripts/brand-design.mjs` and identity changes in
`src/brandIdentity.json`, then commit all generated outputs together.
The check verifies image dimensions and formats, byte equality of static and
embedded images, the SVG design, and manifest icon paths.

## Going live

Merge the reviewed change and deploy the application through the normal project
deployment process. Social platforms retain their own cached images and may
need a refresh or manual replacement:

- Telegram: upload the 512 × 512 profile icon to the bot and channel via their
  management interfaces; upload the 640 × 360 description image via BotFather.
- If a custom R2 bot description image is configured, it continues to take
  priority over the default generated image. Replace or reset it deliberately
  from the authorized admin panel.
- Facebook and WhatsApp: upload the new cover files manually.
- Preserve platform-specific third-party logos, team badges, payment provider
  marks, and historical audit screenshots. These are not Fast X Cash brand assets.
