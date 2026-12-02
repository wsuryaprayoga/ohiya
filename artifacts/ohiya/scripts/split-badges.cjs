// Extract the ten separate alpha-connected emblems from the supplied artwork.
// pngjs is already available in the workspace toolchain; no runtime dependency.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require(require.resolve('pngjs', { paths: [path.resolve('node_modules/.pnpm/node_modules')] }));
const source = path.resolve('attached_assets/Glossy_Achievement_Badge_Collection_1796186851382.png');
const out = path.resolve('artifacts/ohiya/assets/badges');
const image = PNG.sync.read(fs.readFileSync(source));
const { width, height, data } = image;
const seen = new Uint8Array(width * height);
const parts = [];
for (let seed = 0; seed < seen.length; seed++) {
  if (seen[seed] || data[seed * 4 + 3] < 77) continue;
  const pixels = [seed];
  seen[seed] = 1;
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i], x = p % width, y = Math.floor(p / width);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, n = ny * width + nx;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height || seen[n] || data[n * 4 + 3] < 77) continue;
      seen[n] = 1;
      pixels.push(n);
    }
  }
  if (pixels.length > 10000) parts.push(pixels);
}
if (parts.length !== 10) throw new Error(`Expected ten badges, found ${parts.length}`);
const center = (pixels) => pixels.reduce((s, p) => s + p % width, 0) / pixels.length;
const rows = [
  parts.filter((p) => p[0] < width * height / 2).sort((a, b) => center(a) - center(b)),
  parts.filter((p) => p[0] >= width * height / 2).sort((a, b) => center(a) - center(b)),
];
const names = ['first-drop', 'hydro-hero', '7-day-flow', 'consistency-master', 'buddy-drop',
  'hydro-connector', 'hydro-legend', 'first-steps', 'active-walker', 'step-champion'];
fs.mkdirSync(out, { recursive: true });
rows.flat().forEach((pixels, index) => {
  // Keep original antialiasing immediately around the emblem, not floating confetti.
  const mask = new Set();
  for (const p of pixels) {
    const x = p % width, y = Math.floor(p / width);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) mask.add(p + dy * width + dx);
    }
  }
  const xs = [...mask].map((p) => p % width), ys = [...mask].map((p) => Math.floor(p / width));
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const badge = new PNG({ width: 340, height: 410 });
  const offsetX = Math.floor((340 - (maxX - minX + 1)) / 2);
  const offsetY = Math.floor((410 - (maxY - minY + 1)) / 2);
  for (const p of mask) {
    const x = p % width - minX + offsetX, y = Math.floor(p / width) - minY + offsetY;
    data.copy(badge.data, (y * badge.width + x) * 4, p * 4, p * 4 + 4);
  }
  fs.writeFileSync(path.join(out, `${names[index]}.png`), PNG.sync.write(badge));
  for (let p = 0; p < badge.data.length; p += 4) {
    const gray = Math.round(0.2126 * badge.data[p] + 0.7152 * badge.data[p + 1] + 0.0722 * badge.data[p + 2]);
    const muted = Math.round(gray * 0.65 + 155 * 0.35);
    badge.data[p] = badge.data[p + 1] = badge.data[p + 2] = muted;
  }
  fs.writeFileSync(path.join(out, `${names[index]}-locked.png`), PNG.sync.write(badge));
});
console.log(`Separated ${names.length} transparent PNG badges and gray locked variants into ${out}`);
