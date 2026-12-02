// Local game configuration logic (no DOM dependencies). See design/local-and-ai.md.

import { t } from '../i18n';
import type { MessageKey } from '../i18n';
import type { GameMode, LevelMode, SlotIndex } from '../types/lobby';
import { getSlotColor, getSlotColorName } from '../types/lobby';
import type { BotDifficulty, ControlScheme, GameConfig, GamePlayer } from '../types/game';
import { SHARED_SCHEMES } from './input/controlSchemes';
import { sanitizeName } from '../network/roomLogic';

export type LocalSlotKind = 'off' | 'human' | `ai-${BotDifficulty}`;

export const SLOT_KINDS: { kind: LocalSlotKind; label: MessageKey }[] = [
  { kind: 'off', label: 'local.off' },
  { kind: 'human', label: 'local.human' },
  { kind: 'ai-easy', label: 'local.aiEasy' },
  { kind: 'ai-normal', label: 'local.aiNormal' },
  { kind: 'ai-hard', label: 'local.aiHard' },
];

export interface LocalSetupState {
  slots: [LocalSlotKind, LocalSlotKind, LocalSlotKind, LocalSlotKind];
  gameMode: GameMode;
  levelMode: LevelMode;
  /** Names of the humans, by slot; empty or missing = the name of the slot's colour */
  names?: string[];
  /** Gamepads given by hand to a slot, or to nobody: by `Gamepad.index` (design/gamepad.md) */
  pads?: Record<number, SlotIndex | null>;
}

export const SLOTS: SlotIndex[] = [0, 1, 2, 3];

export function defaultLocalSetup(): LocalSetupState {
  return { slots: ['human', 'ai-normal', 'off', 'off'], gameMode: 'ffa', levelMode: 'cycle' };
}

/** Control scheme for each human slot: `solo` when alone, distinct shared schemes otherwise. */
export function assignSchemes(slots: readonly LocalSlotKind[]): Map<SlotIndex, ControlScheme> {
  const humans = SLOTS.filter(i => slots[i] === 'human');
  const schemes = new Map<SlotIndex, ControlScheme>();
  if (humans.length === 1) {
    schemes.set(humans[0]!, 'solo');
  } else {
    humans.forEach((slot, i) => schemes.set(slot, SHARED_SCHEMES[i]!));
  }
  return schemes;
}

export function canStartLocal(setup: LocalSetupState): boolean {
  const active = setup.slots.filter(k => k !== 'off').length;
  return setup.gameMode === 'team' ? active === 4 : active >= 2;
}

/** What a human in a slot is called when they give no name: the slot's colour. */
export function defaultName(gameMode: GameMode, slot: SlotIndex): string {
  const colorName = getSlotColorName(gameMode, slot);
  return gameMode === 'team' ? `${colorName} ${slot < 2 ? 1 : 2}` : colorName;
}

/** Build the game configuration for a local setup. */
export function buildLocalConfig(setup: LocalSetupState): GameConfig {
  const schemes = assignSchemes(setup.slots);
  const players: GamePlayer[] = [];
  for (const slot of SLOTS) {
    const kind = setup.slots[slot]!;
    if (kind === 'off') continue;
    const base = defaultName(setup.gameMode, slot);
    players.push({
      slotIndex: slot,
      nickname: kind === 'human' ? sanitizeName(setup.names?.[slot], base) : t('name.bot', { color: base }),
      color: getSlotColor(setup.gameMode, slot),
      control: kind === 'human'
        ? { type: 'local', scheme: schemes.get(slot)! }
        : { type: 'ai', difficulty: kind.slice(3) as BotDifficulty },
      ...(kind !== 'human' && { bot: kind.slice(3) as BotDifficulty }),
    });
  }
  return { players, gameMode: setup.gameMode, levelMode: setup.levelMode, ...(setup.pads && { padChoices: setup.pads }) };
}
