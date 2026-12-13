// Shared simulation constants (no DOM / browser dependencies)

export const PLAY_WIDTH = 750;
export const PLAY_HEIGHT = 600;

/** Simulation ticks per second (the original game ran at 70 FPS). */
export const TICK_RATE = 70;
export const TICK_MS = 1000 / TICK_RATE;

/** Positions are stored as integers ×1000 for sub-pixel precision. */
export const FIXED_POINT_SCALE = 1000;

/** Ticks after a round ends during which action presses are not taken as "ready" (¼ s). */
export const READY_LOCK_TICKS = Math.round(TICK_RATE / 4);
/** Forcing the next round is possible once the score screen has been up this long */
export const FORCE_AFTER_TICKS = TICK_RATE * 5;
/** Between rounds, action held this long by a player of this machine announces a forced round… */
export const FORCE_SHOW_TICKS = TICK_RATE / 2;
/** …and held this long starts it (design/architecture.md, "Forcing the next round") */
export const FORCE_ROUND_TICKS = TICK_RATE * 5;

/** Speeding up while only bots are alive (design/local-and-ai.md, "Speeding up when only bots are left"). */
export const SPEED_UP_FACTOR = 10;
/** Ticks with only bots alive before the speed-up is offered (1 s). */
export const SPEED_UP_LOCK_TICKS = TICK_RATE;
/** While sped up, a wake-up of the ticking loop simulates for at most this long. */
export const SPEED_UP_BUDGET_MS = 8;
