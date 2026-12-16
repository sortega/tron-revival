// The English version of the "Muerte ridícula" sign of the side panel: "Dumb death",
// drawn like the original (sprites-source/ridiculous_death.png): two lines up a 50 x 150
// slot, the second starting higher, in a bold slab serif with hard pixels.
//   node scripts/make-dumb-death-sign.mjs && npm run sprites
// Needs Google Chrome and the Rockwell font (it comes with macOS). The result is a
// picture, so the game shows the same lettering on every device.

import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const WIDTH = 50;
const HEIGHT = 150;
// Measured on the original: the baseline of each line, the height of its tallest
// letters (19 px), about 13 px a letter — narrower and heavier than Rockwell Bold, so the
// letters are squeezed and thickened — and the second line starting half a line higher.
const LINES = [
  { text: 'Dumb', baselineX: 24 },
  { text: 'death', baselineX: 46 },
];
const ASCENT = 19;
const SQUEEZE = 0.86;     // Along the line
const THICKEN = 0.7;      // Pixels added to every stroke
const INK = [16, 16, 12];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const alpha = await page.evaluate(({ WIDTH, HEIGHT, LINES, ASCENT, SQUEEZE, THICKEN }) => {
  const SCALE = 8;   // Drawn large and reduced, so that the hard edges are the font's and not the rasteriser's
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  // The size at which the tallest letter ("d", "b") is ASCENT pixels
  ctx.font = 'bold 100px Rockwell';
  const size = (100 * ASCENT) / ctx.measureText('d').actualBoundingBoxAscent;
  ctx.font = `bold ${size * SCALE}px Rockwell`;
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = THICKEN * SCALE;
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
  // The second line starts half a first line higher, and the two together are centred
  const lengths = LINES.map(line => (ctx.measureText(line.text).width * SQUEEZE) / SCALE);
  const stagger = lengths[0] / 2;
  const extent = Math.max(lengths[0], stagger + lengths[1]);
  const bottom = HEIGHT / 2 + extent / 2;
  LINES.forEach((line, i) => {
    ctx.save();
    ctx.translate(line.baselineX * SCALE, (bottom - (i === 0 ? 0 : stagger)) * SCALE);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(SQUEEZE, 1);
    ctx.fillText(line.text, 0, 0);
    ctx.strokeText(line.text, 0, 0);
    ctx.restore();
  });
  const big = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  // Each pixel: inked if more than half of its area is
  const out = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      let sum = 0;
      for (let dy = 0; dy < SCALE; dy++) for (let dx = 0; dx < SCALE; dx++) sum += big[((y * SCALE + dy) * canvas.width + x * SCALE + dx) * 4 + 3];
      out.push(sum / (SCALE * SCALE) > 127 ? 1 : 0);
    }
  }
  return { out, font: document.fonts.check('bold 20px Rockwell') };
}, { WIDTH, HEIGHT, LINES, ASCENT, SQUEEZE, THICKEN });
await browser.close();
if (!alpha.font) throw new Error('The Rockwell font is not installed: the sign would be drawn with another one');

const png = new PNG({ width: WIDTH, height: HEIGHT });
alpha.out.forEach((inked, i) => {
  png.data[i * 4] = INK[0];
  png.data[i * 4 + 1] = INK[1];
  png.data[i * 4 + 2] = INK[2];
  png.data[i * 4 + 3] = inked ? 255 : 0;
});
writeFileSync('sprites-source/dumb_death.png', PNG.sync.write(png));
console.log('sprites-source/dumb_death.png written');
