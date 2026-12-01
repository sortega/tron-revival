// The password-locked relay, as the browser sees it: is one published, has this browser
// unlocked it. See design/networking.md, "The relay is off until somebody unlocks it".

import { isLockedRelay, lockId, unlockRelay } from './relayVault';
import type { LockedRelay } from './relayVault';

const STORAGE_KEY = 'teratron-relay';
const LOCK_FETCH_TIMEOUT_MS = 4000;

/** `none`: no relay is published. `locked`: one is, and it needs the password. `on`: in use. */
export type RelayState = 'none' | 'locked' | 'on';

let lockFile: Promise<LockedRelay | null> | null = null;

/** The published lock file, if there is one. */
function loadLock(): Promise<LockedRelay | null> {
  lockFile ??= (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), LOCK_FETCH_TIMEOUT_MS);
      const response = await fetch(`${import.meta.env.BASE_URL}relay.lock.json`, { signal: controller.signal, cache: 'no-cache' });
      clearTimeout(timer);
      if (!response.ok) return null;
      const json: unknown = await response.json();
      return isLockedRelay(json) ? json : null;
    } catch {
      return null;   // Not published (or the dev server answered with a page)
    }
  })();
  return lockFile;
}

function stored(): { id: string; ice: string } | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { id?: unknown; ice?: unknown } | null;
    return parsed && typeof parsed.id === 'string' && typeof parsed.ice === 'string' ? { id: parsed.id, ice: parsed.ice } : null;
  } catch {
    return null;
  }
}

/** The ICE servers of the relay as JSON, if this browser unlocked the file now published. */
export async function unlockedRelay(): Promise<string | null> {
  const saved = stored();
  if (!saved) return null;
  const lock = await loadLock();
  // The locks were changed (or the relay withdrawn): what we had is of no use
  if (!lock || lockId(lock) !== saved.id) {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return saved.ice;
}

export async function relayState(): Promise<RelayState> {
  if (!(await loadLock())) return 'none';
  return (await unlockedRelay()) !== null ? 'on' : 'locked';
}

/** Try a password. True if it opened the relay, which is then remembered. */
export async function enableRelay(password: string): Promise<boolean> {
  const lock = await loadLock();
  if (!lock || !globalThis.crypto?.subtle) return false;
  const ice = await unlockRelay(lock, password);
  if (ice === null) return false;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: lockId(lock), ice }));
  return true;
}

export function disableRelay(): void {
  localStorage.removeItem(STORAGE_KEY);
}
