// The one-shot events of a simulation frame that change the picture (trail growth,
// cleared pixels, deaths...), applied to a renderer. Shared by the game screen and the
// game behind the main menu. Must be called exactly once per simulated frame, in order.

import type { TronGameStateData } from '../types/game';
import type { TronRenderer } from './TronRenderer';

export function applyFrameToRenderer(renderer: TronRenderer, state: TronGameStateData): void {
  if (state.roundStarted) {
    renderer.clearTrails();
  }
  // Eraser wipes everything drawn so far; segments in the same frame come after it
  if (state.eraserUsed) {
    renderer.restoreLevel();
  }
  for (const { slotIndex, segments } of state.newTrailSegments) {
    renderer.addTrailSegments(slotIndex, segments);
  }
  if (state.round.phase === 'playing') renderer.addPaths(state.round.players);
  if (state.borderSegments) {
    for (const { color, segments } of state.borderSegments) {
      renderer.addBorderSegments(color, segments);
    }
  }
  if (state.clearedLines) renderer.clearLines(state.clearedLines);
  if (state.clearedAreas) {
    for (const { x, y, w, h } of state.clearedAreas) {
      renderer.clearRect(x, y, w, h);
    }
  }
  if (state.deaths) {
    for (const d of state.deaths) renderer.recordDeath(d.slotIndex, d.cause, d.by);
  }
  if (state.ridiculousDeathSlots) {
    for (const slot of state.ridiculousDeathSlots) {
      renderer.triggerRidiculousDeath(slot);
    }
  }
  renderer.updateColorBlindness(state.colorBlindnessFrames ?? 0);
  renderer.updateWhiteFlash(state.whiteFlashFrames ?? 0);
}
