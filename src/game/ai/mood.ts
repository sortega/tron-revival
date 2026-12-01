// What a bot is up to, for its face in the side panel (no DOM dependencies).
// See design/local-and-ai.md, "Moods".

import type { BotMood } from '../../types/game';
import type { BotController } from './BotController';

/** A face stays at least this long (ticks), so that it can be read. */
export const MOOD_HOLD_TICKS = 35;

/** The mood behind what the planner is after; `panic`: something is right ahead. */
export function moodOf(goalKind: BotController['goalKind'], panic: boolean): BotMood {
  if (panic) return 'flee';
  switch (goalKind) {
    case 'seek':
    case 'deny':
      return 'hunt';
    case 'flee':
    case 'defuse':
      return 'flee';
    case 'item':
      return 'want';
    default:
      return 'calm';
  }
}

/** Slows the changes of mood down to what a face can show. */
export class MoodKeeper {
  private shown: BotMood = 'calm';
  private since = MOOD_HOLD_TICKS;

  /** One tick with the mood of the moment; returns the mood to show. */
  update(mood: BotMood): BotMood {
    this.since++;
    if (mood !== this.shown && this.since >= MOOD_HOLD_TICKS) {
      this.shown = mood;
      this.since = 0;
    }
    return this.shown;
  }

  reset(): void {
    this.shown = 'calm';
    this.since = MOOD_HOLD_TICKS;
  }
}
