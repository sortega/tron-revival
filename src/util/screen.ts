// Full screen and the screen wake lock (design/full-screen.md).

/* eslint-disable @typescript-eslint/no-explicit-any */
const doc = (): any => document;

export const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const;

export function fullscreenSupported(): boolean {
  return !!(doc().fullscreenEnabled ?? doc().webkitFullscreenEnabled);
}

/** The element that is in full screen, if any. */
export function fullscreenElement(): Element | null {
  return doc().fullscreenElement ?? doc().webkitFullscreenElement ?? doc().mozFullScreenElement ?? null;
}

/** Put `el` in full screen, or leave full screen if anything is in it. */
export function toggleFullscreen(el: Element): void {
  const d = doc();
  const e = el as any;
  // A refusal (no user gesture, a policy) is not an error worth reporting
  const quiet = (result: unknown): void => { (result as Promise<void> | undefined)?.catch?.(() => {}); };
  if (fullscreenElement()) {
    quiet((d.exitFullscreen ?? d.webkitExitFullscreen ?? d.mozCancelFullScreen)?.call(d));
  } else {
    quiet((e.requestFullscreen ?? e.webkitRequestFullscreen ?? e.mozRequestFullScreen)?.call(e));
  }
}

/**
 * Keep the display on until the returned function is called. The browser drops the lock
 * when the tab is hidden, so it is asked for again when the tab comes back. Does nothing
 * where there is no Wake Lock API or the system refuses.
 */
export function keepScreenAwake(): () => void {
  const wakeLock = (navigator as any).wakeLock as { request(type: 'screen'): Promise<{ release(): Promise<void> }> } | undefined;
  if (!wakeLock) return () => {};
  let lock: { release(): Promise<void> } | null = null;
  let stopped = false;
  let asking = false;
  const ask = (): void => {
    if (stopped || asking || document.visibilityState !== 'visible') return;
    asking = true;
    wakeLock.request('screen').then((got) => {
      if (stopped) void got.release().catch(() => {});
      else lock = got;
    }).catch(() => {}).finally(() => { asking = false; });
  };
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') { lock = null; ask(); }
  };
  document.addEventListener('visibilitychange', onVisible);
  ask();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onVisible);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
