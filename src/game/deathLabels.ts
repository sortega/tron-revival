// Wording of deaths on the round summary. See design/architecture.md (Rendering).
// The texts are in src/locales (death.*).

import { t } from '../i18n';
import type { DeathCause } from '../types/game';

// How a death reads on the round summary. `killer` is the name of whoever did it
// (null if nobody or unknown); `self` when the victim did it to themselves; `level`
// when it was a level gun.
export function describeDeath(cause: DeathCause, killer: string | null, self: boolean, level: boolean): string {
  const name = killer ?? '';
  switch (cause) {
    case 'trail': return killer ? t('death.trailOf', { name }) : t('death.trail');
    case 'own-trail': return t('death.ownTrail');
    case 'level': return t('death.level');
    case 'crossing': return killer ? t('death.crossingWith', { name }) : t('death.crossing');
    case 'tracer':
      if (level) return t('death.shotLevel');
      return self ? t('death.shotOwn') : killer ? t('death.shotBy', { name }) : t('death.shot');
    case 'bullet': return self ? t('death.blownOwn') : killer ? t('death.blownBy', { name }) : t('death.blown');
    case 'bomb': return self ? t('death.bombedOwn') : killer ? t('death.bombedBy', { name }) : t('death.bombed');
    case 'bodyguard': return killer ? t('death.satelliteOf', { name }) : t('death.satellite');
    case 'door': return t('death.door');
  }
}
