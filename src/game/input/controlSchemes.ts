// Keyboard control schemes (no DOM dependencies)

import { t } from '../../i18n';
import type { ControlScheme } from '../../types/game';

export interface SchemeKeys {
  readonly label: string;   // Short human-readable description, in the current language
  left: string[];     // KeyboardEvent.code values
  right: string[];
  action: string[];
}

export const CONTROL_SCHEMES: Record<ControlScheme, SchemeKeys> = {
  solo: {
    get label() { return t('keys.solo'); },
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    action: ['Space', 'ArrowUp', 'KeyW'],
  },
  arrows: { get label() { return t('keys.arrows'); }, left: ['ArrowLeft'], right: ['ArrowRight'], action: ['ArrowUp', 'Space'] },
  wasd: { get label() { return t('keys.wasd'); }, left: ['KeyA'], right: ['KeyD'], action: ['KeyW'] },
  ijkl: { get label() { return t('keys.ijkl'); }, left: ['KeyJ'], right: ['KeyL'], action: ['KeyI'] },
  numpad: { get label() { return t('keys.numpad'); }, left: ['Numpad4'], right: ['Numpad6'], action: ['Numpad8'] },
};

/** Schemes that can be combined on one keyboard (everything except `solo`). */
export const SHARED_SCHEMES: ControlScheme[] = ['arrows', 'wasd', 'ijkl', 'numpad'];
