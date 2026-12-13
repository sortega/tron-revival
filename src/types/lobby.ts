// Lobby types for Teratron

import { t } from '../i18n';
import type { BotDifficulty } from './game';

export type SlotIndex = 0 | 1 | 2 | 3;
export type GameMode = 'ffa' | 'team';
export type LevelMode = 'cycle' | string;  // 'cycle' or specific level id

// FFA colors (full #rrggbb format)
export const FFA_COLORS: Record<SlotIndex, string> = {
  0: '#ff4444', // Red
  1: '#44ff44', // Green
  2: '#4444ff', // Blue
  3: '#ffff44', // Yellow
};

const FFA_COLOR_KEYS = ['color.red', 'color.green', 'color.blue', 'color.yellow'] as const;

// Team colors (full #rrggbb format)
export const TEAM_COLORS = {
  purple: '#aa00aa', // Team Purple (slots 0, 2)
  brown: '#aa6600',  // Team Brown (slots 1, 3)
};

export function getSlotColor(mode: GameMode, slotIndex: SlotIndex): string {
  if (mode === 'ffa') {
    return FFA_COLORS[slotIndex];
  }
  // Team mode: slots 0,2 = purple, slots 1,3 = brown
  return slotIndex % 2 === 0 ? TEAM_COLORS.purple : TEAM_COLORS.brown;
}

export function getSlotColorName(mode: GameMode, slotIndex: SlotIndex): string {
  if (mode === 'ffa') {
    return t(FFA_COLOR_KEYS[slotIndex]);
  }
  return t(slotIndex % 2 === 0 ? 'color.purple' : 'color.brown');
}

export interface PlayerSlot {
  slotIndex: SlotIndex;
  peerId: string | null;  // null = slot is open
  nickname: string;
  isHost: boolean;
  ai?: BotDifficulty;     // Set when the slot is a bot run by the host
  guest?: number;         // Set when somebody else on `peerId`'s machine plays here (their guest id)
  hostName?: string;      // ...and the name of the user who brought them
}

/** Pseudo peer id of the bot occupying a slot. */
export function aiPeerId(slotIndex: SlotIndex): string {
  return `ai:${slotIndex}`;
}

export interface ChatMessage {
  id: string;
  senderSlotIndex: SlotIndex | null; // null for non-players
  senderNickname: string;
  text: string;
  timestamp: number;
}

export interface Spectator {
  peerId: string;
  nickname: string;
  queued?: boolean;   // Asked to play from the next round
}

export interface LobbyState {
  roomId: string;
  hostPeerId: string;
  gameMode: GameMode;
  levelMode: LevelMode;
  slots: [PlayerSlot, PlayerSlot, PlayerSlot, PlayerSlot];
  chatMessages: ChatMessage[];
  spectators: Spectator[];
}

export function createEmptySlot(slotIndex: SlotIndex): PlayerSlot {
  return {
    slotIndex,
    peerId: null,
    nickname: '',
    isHost: false,
  };
}

export function createInitialLobbyState(roomId: string, hostPeerId: string): LobbyState {
  // All slots start empty - host will choose their slot
  const slots: [PlayerSlot, PlayerSlot, PlayerSlot, PlayerSlot] = [
    createEmptySlot(0),
    createEmptySlot(1),
    createEmptySlot(2),
    createEmptySlot(3),
  ];

  return {
    roomId,
    hostPeerId,
    gameMode: 'ffa',
    levelMode: 'cycle',
    slots,
    chatMessages: [],
    spectators: [],
  };
}

export function getFilledSlotCount(state: LobbyState): number {
  return state.slots.filter(s => s.peerId !== null).length;
}

/** Fewest players of a game: two, or three in team mode (two against one; design/teams.md) */
export function minPlayers(gameMode: GameMode): number {
  return gameMode === 'team' ? 3 : 2;
}

export function canStartGame(state: LobbyState): boolean {
  return getFilledSlotCount(state) >= minPlayers(state.gameMode);
}

export function findFirstOpenSlot(state: LobbyState): SlotIndex | null {
  for (const slot of state.slots) {
    if (slot.peerId === null) {
      return slot.slotIndex;
    }
  }
  return null;
}

export function findSlotByPeerId(state: LobbyState, peerId: string): PlayerSlot | null {
  return state.slots.find(s => s.peerId === peerId) ?? null;
}
