// The white flash of two bombs colliding (no DOM dependencies). See design/projectiles.md.

/** Ticks the flash lasts: all white first, then fading. */
export const WHITE_FLASH_SOLID = 28;
export const WHITE_FLASH_FADE = 280;
export const WHITE_FLASH_DURATION = WHITE_FLASH_SOLID + WHITE_FLASH_FADE;

/** How white the arena is with `framesLeft` ticks of the flash to go: 1 = completely. */
export function whiteFlashAlpha(framesLeft: number): number {
  if (framesLeft <= 0) return 0;
  return Math.min(1, framesLeft / WHITE_FLASH_FADE);
}
