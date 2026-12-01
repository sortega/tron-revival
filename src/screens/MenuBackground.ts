// A game between bots behind the main menu: the arena only, without sound, scaled to
// cover the window. See design/screen-layout.md, "A game behind the main menu".

import { PLAY_HEIGHT, PLAY_WIDTH } from '../game/constants';
import { applyFrameToRenderer } from '../game/frameEvents';
import { buildLocalConfig } from '../game/localSetup';
import { createHostSession } from '../game/session/WorkerHostSession';
import type { GameSession } from '../game/session/GameSession';
import { Ticker } from '../game/Ticker';
import { TronRenderer } from '../game/TronRenderer';
import { LEVELS } from '../types/game';

/** The whole canvas of the renderer: the arena and, to its right, the side panel. */
const CANVAS_WIDTH = 800;

/** False when the background should not be shown at all. */
export function menuBackgroundWanted(): boolean {
  if (new URLSearchParams(location.search).get('menubg') === '0') return false;
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export class MenuBackground {
  private readonly root: HTMLElement;
  private readonly renderer: TronRenderer;
  private readonly session: GameSession;
  private readonly ticker: Ticker;
  private loadedLevel = -1;
  private loading = false;
  private dirty = true;
  private destroyed = false;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'menu-background';
    this.root.setAttribute('aria-hidden', 'true');
    document.body.prepend(this.root);

    const config = buildLocalConfig({
      slots: ['ai-easy', 'ai-easy', 'ai-easy', 'ai-easy'], gameMode: 'ffa', levelMode: 'blueprint',
    });
    this.renderer = new TronRenderer(this.root, config.players, false, true);
    this.session = createHostSession(config);
    this.session.onFrame = (frame) => {
      applyFrameToRenderer(this.renderer, frame);
      this.dirty = true;
    };
    // (No sound: only the game screen plays the sound events of a frame)

    this.layout();
    window.addEventListener('resize', this.layout);
    this.ticker = new Ticker(
      () => this.session.step(new Map()),
      () => this.draw(),
      { runInBackground: false },
    );
    this.ticker.start();
  }

  // Scale the arena to cover the window, centred; the side panel falls off to the right
  private readonly layout = (): void => {
    const scale = Math.max(window.innerWidth / PLAY_WIDTH, window.innerHeight / PLAY_HEIGHT);
    const canvas = this.renderer.element;
    canvas.style.position = 'absolute';
    canvas.style.width = `${CANVAS_WIDTH * scale}px`;
    canvas.style.height = `${PLAY_HEIGHT * scale}px`;
    canvas.style.left = `${(window.innerWidth - PLAY_WIDTH * scale) / 2}px`;
    canvas.style.top = `${(window.innerHeight - PLAY_HEIGHT * scale) / 2}px`;
  };

  private draw(): void {
    const view = this.session.getViewState();
    if (!view) return;
    const levelIndex = view.match.currentLevelIndex;
    if (levelIndex !== this.loadedLevel) {
      const level = LEVELS[levelIndex];
      if (level && !this.loading) {
        this.loading = true;
        this.renderer.loadLevel(level).then((obstacles) => {
          if (this.destroyed) return;
          this.session.setLevelObstacles(levelIndex, obstacles);
          this.loadedLevel = levelIndex;
          this.dirty = true;
          this.root.classList.add('menu-background-on');
        }).catch(() => { /* No level, no background */ });
      }
      return;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer.render(view.round, view.match, undefined, undefined, view.overlayTrails);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('resize', this.layout);
    this.ticker.stop();
    this.session.onFrame = null;
    this.session.destroy();
    this.renderer.destroy();
    this.root.remove();
  }
}
