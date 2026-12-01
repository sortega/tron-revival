// How a round went for a player, for the table between rounds (no DOM dependencies).
// See design/teams.md.

import type { GameMode, SlotIndex } from '../types/lobby';

/**
 * Cup for a player still standing on the winning side, skull for everybody else; null
 * before the first round. In team mode a dead member of the winning team has the skull.
 */
export function roundBadge(
  slot: SlotIndex, alive: boolean, roundWinner: SlotIndex | 'draw' | null, gameMode: GameMode,
): 'cup' | 'skull' | null {
  if (roundWinner === null) return null;
  if (roundWinner === 'draw' || !alive) return 'skull';
  const won = gameMode === 'team' ? slot % 2 === roundWinner % 2 : slot === roundWinner;
  return won ? 'cup' : 'skull';
}
