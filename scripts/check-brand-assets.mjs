import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { manifest, ogBanner, telegramGraphics } from "./brand-design.mjs";

const root = new URL("../", import.meta.url);
const read = (name) => readFile(new URL(name, root));
const readText = async (name) => (await read(name)).toString("utf8");
const master = await sharp(await read("public/brand/fastxcash-logo.png")).metadata();
assert.equal(master.format, "png");
assert.equal(master.width, master.height, "Master logo must be square");
const dimensions = {
  "public/favicon-64.png": [64, 64, "png"],
  "public/favicon.png": [192, 192, "png"],
  "public/brand/icon-512.png": [512, 512, "png"],
  "public/brand/icon-maskable-512.png": [512, 512, "png"],
  "public/brand/fastxcash-og-banner.png": [1200, 630, "png"],
  "public/og-image.jpg": [1200, 630, "jpeg"],
  "public/brand/FastXCash_Facebook_cover.jpg": [1640, 624, "jpeg"],
  "public/brand/FastXCash_WhatsApp_cover.jpg": [1280, 720, "jpeg"],
  "public/bot-description-640x360.jpg": [640, 360, "jpeg"],
};
for (const { filename } of telegramGraphics("")) {
  dimensions[`public/assets/telegram/${filename}.jpg`] = [1600, 900, "jpeg"];
  dimensions[`public/assets/telegram/${filename}.webp`] = [1600, 900, "webp"];
}
for (const [name, expected] of Object.entries(dimensions)) {
  const { width, height, format } = await sharp(await read(name)).metadata();
  assert.deepEqual([width, height, format], expected, name);
}

function constant(source, name) {
  const match = source.match(new RegExp(`(?:^|\\n)(?:export )?const ${name} = ("(?:[^"\\\\]|\\\\.)*");`));
  assert.ok(match, `Missing generated constant: ${name}`);
  return JSON.parse(match[1]);
}

const pairs = [
  ["src/brandLogo.ts", "PNG_64_BASE64", "public/favicon-64.png"],
  ["src/brandFaviconData.ts", "FAVICON_PNG_BASE64", "public/favicon.png"],
  ["src/botDescriptionImageData.ts", "BOT_DESCRIPTION_IMAGE_BASE64", "public/bot-description-640x360.jpg"],
  ["src/ogImage.ts", "OG_IMAGE_PNG_BASE64", "public/brand/fastxcash-og-banner.png"],
  ["src/ogImage.ts", "OG_IMAGE_JPEG_BASE64", "public/og-image.jpg"],
];
for (const [source, name, asset] of pairs) {
  const embedded = Buffer.from(constant(await readText(source), name), "base64");
  assert.ok(embedded.equals(await read(asset)), `Fallback does not match ${asset}`);
}

const ogSvg = constant(await readText("src/ogImage.ts"), "OG_IMAGE_SVG");
const logoUri = ogSvg.match(/href="(data:image\/jpeg;base64,[^"]+)"/)?.[1];
assert.ok(logoUri, "The SVG OG variant must contain the official logo");
assert.equal(ogSvg, ogBanner(logoUri), "SVG OG design differs from the shared brand template");

const actualManifest = JSON.parse(await readText("public/manifest.json"));
assert.deepEqual(actualManifest, manifest);
for (const icon of actualManifest.icons) {
  const { width, height, format } = await sharp(await read("public" + icon.src)).metadata();
  assert.equal(`${width}x${height}`, icon.sizes);
  assert.equal(format, "png");
}
assert.ok(actualManifest.icons.some(({ purpose }) => purpose === "maskable"));

console.log(`Brand assets verified: ${Object.keys(dimensions).length} images, ${pairs.length} embedded fallbacks, OG SVG template, and manifest.`);
