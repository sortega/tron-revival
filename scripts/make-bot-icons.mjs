// Draws the robot heads that mark bots in the side panel (design/local-and-ai.md): one
// per difficulty and mood, 24x24: sprites-source/bot_{easy,normal,hard}.png (calm) and
// bot_{difficulty}_{hunt,flee,want}.png. Run `npm run sprites` afterwards.
//
//   node scripts/make-bot-icons.mjs
//   node scripts/make-bot-icons.mjs --preview out.png   (all twelve, 8 times as big)

import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const SIZE = 24;
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

// Per difficulty: the light of the eyes and the antenna, and the face
const LOOKS = {
  easy: { light: [60, 220, 60], glow: [190, 255, 190] },
  normal: { light: [255, 200, 0], glow: [255, 245, 170] },
  hard: { light: [255, 30, 30], glow: [255, 170, 150] },
};

function draw(kind, mood = 'calm') {
  const { light, glow } = LOOKS[kind];
  const png = new PNG({ width: SIZE, height: SIZE });
  const set = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const i = (y * SIZE + x) * 4;
    png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
  };
  const rect = (x0, y0, x1, y1, c) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c);
  };
  // Brushed metal like the H-bomb icon: lighter at the top left, a little grain
  const metal = (x, y) => {
    const grain = ((x * 7 + y * 13) % 5) * 5;
    const v = Math.round(215 - (y - 5) * 6 - Math.max(0, x - 12) * 3 - grain);
    return [v, v, Math.min(255, v + 6)];
  };

  // Antenna
  rect(11, 2, 12, 5, [90, 90, 96]);
  rect(10, 0, 13, 2, BLACK);
  rect(11, 0, 12, 1, light);
  if (kind === 'hard') {
    // Horns instead of a friendly bulb on its own
    for (let k = 0; k < 4; k++) { set(3 + k, 2 + k, BLACK); set(4 + k, 2 + k, [120, 120, 126]); }
    for (let k = 0; k < 4; k++) { set(20 - k, 2 + k, BLACK); set(19 - k, 2 + k, [120, 120, 126]); }
  }

  // Ears
  rect(0, 10, 2, 15, BLACK);
  rect(1, 11, 2, 14, [110, 110, 118]);
  rect(21, 10, 23, 15, BLACK);
  rect(21, 11, 22, 14, [80, 80, 88]);

  // Head: outline with cut corners, then the metal
  rect(3, 5, 20, 22, BLACK);
  rect(2, 6, 21, 21, BLACK);
  for (let y = 6; y <= 21; y++) for (let x = 3; x <= 20; x++) set(x, y, metal(x, y));
  for (const [x, y] of [[3, 6], [20, 6], [3, 21], [20, 21]]) set(x, y, BLACK);
  rect(4, 6, 19, 6, [240, 240, 248]);   // Shine along the top

  const calmFace = () => {
    // Eyes
    if (kind === 'easy') {
      for (const x0 of [6, 14]) {
        rect(x0, 9, x0 + 3, 14, BLACK);
        rect(x0 - 1, 10, x0 + 4, 13, BLACK);
        rect(x0, 10, x0 + 3, 13, light);
        rect(x0 + 1, 10, x0 + 1, 11, glow);
      }
    } else if (kind === 'normal') {
      for (const x0 of [5, 14]) {
        rect(x0, 10, x0 + 4, 13, BLACK);
        rect(x0 + 1, 11, x0 + 3, 12, light);
        set(x0 + 1, 11, glow);
      }
    } else {
      // Slanted: high at the outside, low towards the nose
      for (const side of [0, 1]) {
        for (let k = 0; k < 6; k++) {
          const x = side === 0 ? 5 + k : 18 - k;
          const top = 9 + Math.floor(k / 2);
          rect(x, top - 1, x, 14, BLACK);
          if (k > 0 && k < 5) rect(x, top + 1, x, 13, light);
        }
        set(side === 0 ? 7 : 16, 12, glow);
      }
    }

    // Mouth
    if (kind === 'easy') {
      rect(7, 18, 16, 18, BLACK);
      set(6, 17, BLACK); set(17, 17, BLACK);
    } else if (kind === 'normal') {
      rect(6, 16, 17, 19, BLACK);
      rect(7, 17, 16, 18, [60, 60, 66]);
      for (let x = 8; x <= 16; x += 2) rect(x, 17, x, 18, [200, 200, 208]);
    } else {
      rect(5, 16, 18, 20, BLACK);
      rect(6, 17, 17, 19, WHITE);
      for (let x = 6; x <= 17; x++) {
        const phase = (x - 6) % 4;            // Teeth: a zigzag between the jaws
        set(x, phase < 2 ? 17 + phase : 21 - phase, BLACK);
      }
    }
  };
  if (mood === 'calm') {
    calmFace();
  } else if (mood === 'hunt') {
    // Angry: slits under heavy brows that meet over the nose, and a hard mouth
    for (const side of [0, 1]) {
      const at = (k) => (side === 0 ? 4 + k : 19 - k);
      for (let k = 0; k < 6; k++) {
        const top = 9 + Math.floor(k / 2);
        rect(at(k), top - 2, at(k), top - 1, BLACK);            // Brow
        rect(at(k), top, at(k), 14, BLACK);
        if (k > 0 && k < 5) rect(at(k), top + 1, at(k), 13, light);
      }
      set(at(6), 10, BLACK); set(at(6), 11, BLACK);
      set(at(2), 12, kind === 'hard' ? WHITE : glow);
    }
    if (kind === 'hard') {
      // Jaws wide open
      rect(4, 15, 19, 21, BLACK);
      rect(5, 16, 18, 20, [120, 0, 0]);
      for (let x = 5; x <= 18; x++) {
        const tooth = (x - 5) % 4 < 2;
        if (tooth) { rect(x, 16, x, 17, WHITE); rect(x, 19, x, 20, WHITE); }
      }
    } else if (kind === 'normal') {
      // Bared teeth, corners down
      rect(6, 16, 17, 19, BLACK);
      rect(7, 17, 16, 18, WHITE);
      for (let x = 8; x <= 16; x += 2) rect(x, 17, x, 18, BLACK);
      set(5, 19, BLACK); set(18, 19, BLACK); set(5, 20, BLACK); set(18, 20, BLACK);
    } else {
      // A frown
      rect(7, 17, 16, 17, BLACK);
      set(6, 18, BLACK); set(17, 18, BLACK); set(5, 19, BLACK); set(18, 19, BLACK);
    }
  } else if (mood === 'flee') {
    // Scared: eyes wide open with small pupils, raised brows, a trembling mouth, sweat
    for (const x0 of [5, 13]) {
      rect(x0 + 1, 8, x0 + 4, 15, BLACK);
      rect(x0, 9, x0 + 5, 14, BLACK);
      rect(x0 + 1, 9, x0 + 4, 14, WHITE);
      rect(x0 + 2, 11, x0 + 3, 12, light);
    }
    for (let x = 6; x <= 17; x++) set(x, (x % 4 < 2) ? 18 : 19, BLACK);
    for (let x = 7; x <= 16; x++) set(x, (x % 4 < 2) ? 19 : 20, BLACK);
    const drop = [90, 190, 255];
    set(20, 7, drop); rect(19, 8, 20, 9, drop); set(20, 8, [200, 235, 255]);
  } else {
    // Wants something: a star in each eye and the mouth open in a grin
    for (const x0 of [5, 13]) {
      rect(x0 + 1, 8, x0 + 4, 15, BLACK);
      rect(x0, 9, x0 + 5, 14, BLACK);
      rect(x0 + 1, 9, x0 + 4, 14, light);
      rect(x0 + 2, 9, x0 + 3, 14, WHITE);
      rect(x0 + 1, 11, x0 + 4, 12, WHITE);
      set(x0 + 1, 9, glow); set(x0 + 4, 14, glow);
    }
    rect(6, 17, 17, 17, BLACK);
    rect(7, 18, 16, 19, BLACK);
    rect(8, 20, 15, 20, BLACK);
    rect(8, 18, 15, 18, WHITE);
    rect(10, 19, 13, 19, [255, 110, 130]);
    set(5, 16, BLACK); set(18, 16, BLACK);
  }
  return PNG.sync.write(png);
}

const MOODS = ['calm', 'hunt', 'flee', 'want'];
const preview = process.argv.indexOf('--preview');
if (preview > 0) {
  // All of them side by side, enlarged, on the grey of a side panel
  const scale = 8;
  const kinds = Object.keys(LOOKS);
  const sheet = new PNG({ width: MOODS.length * (SIZE + 4) * scale, height: kinds.length * (SIZE + 4) * scale });
  for (let i = 0; i < sheet.data.length; i += 4) sheet.data.set([70, 70, 70, 255], i);
  kinds.forEach((kind, row) => MOODS.forEach((mood, col) => {
    const icon = PNG.sync.read(draw(kind, mood));
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      if (icon.data[i + 3] === 0) continue;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const o = (((row * (SIZE + 4) + 2 + y) * scale + dy) * sheet.width + (col * (SIZE + 4) + 2 + x) * scale + dx) * 4;
        sheet.data.set(icon.data.subarray(i, i + 4), o);
      }
    }
  }));
  writeFileSync(process.argv[preview + 1], PNG.sync.write(sheet));
} else {
  for (const kind of Object.keys(LOOKS)) {
    for (const mood of MOODS) {
      const file = `sprites-source/bot_${kind}${mood === 'calm' ? '' : `_${mood}`}.png`;
      writeFileSync(file, draw(kind, mood));
      console.log(file);
    }
  }
}
