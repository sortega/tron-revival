// The English versions of the colour-blindness banners: "Daltonismo" without its last
// letter, "Daltonism". The letters are the original's; the "o" is cut out along the gap
// between it and the "m" (the two touch in places, so the cut is given row by row).
//   node scripts/make-daltonism-sprites.mjs && npm run sprites

import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const BANNERS = [
  {
    name: 'color_blind_to_left',
    // Row -> first column of the "o"; it ends before the stroke that follows the word
    cut: { 7: 125, 8: 124, 9: 123, 10: 123, 11: 122, 12: 122, 13: 122, 14: 121, 15: 121, 16: 121, 17: 120, 18: 120, 19: 121 },
    until: 136,
  },
  {
    name: 'color_blind_to_right',
    cut: { 5: 180, 6: 179, 7: 180, 8: 180, 9: 181, 10: 181, 11: 182, 12: 182, 13: 183, 14: 183, 15: 184, 16: 184, 17: 185 },
    until: 199,
    // The line under the word ends with the word
    underline: { rows: [21, 22, 23, 24], from: 183 },
  },
];

for (const banner of BANNERS) {
  const png = PNG.sync.read(readFileSync(`sprites-source/${banner.name}.png`));
  const clear = (x, y) => { png.data[(y * png.width + x) * 4 + 3] = 0; };
  for (const [row, from] of Object.entries(banner.cut)) {
    for (let x = from; x <= banner.until; x++) clear(x, Number(row));
  }
  for (const row of banner.underline?.rows ?? []) {
    for (let x = banner.underline.from; x < png.width; x++) clear(x, row);
  }
  const out = `sprites-source/${banner.name}_en.png`;
  writeFileSync(out, PNG.sync.write(png));
  console.log(`${out} written`);
}
