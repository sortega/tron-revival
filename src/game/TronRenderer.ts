// TronRenderer - Canvas rendering for the Tron game

import { DeathReplays, REPLAY_SIZE, framesAt } from './deathReplays';
import { getLocale, t, t as i18n } from '../i18n';
import { FULLSCREEN_EVENTS, fullscreenElement } from '../util/screen';
import { decodePng } from './png';
import type { GameMode, SlotIndex } from '../types/lobby';
import { FFA_COLORS, TEAM_COLORS, getSlotColor } from '../types/lobby';
import { NO_OWNER, botOf } from '../types/game';
import { roundBadge } from './roundResult';
import { whiteFlashAlpha } from './flash';
import { describeDeath } from './deathLabels';
import { CONTROL_SCHEMES } from './input/controlSchemes';
import type { TronRoundState, TronMatchState, TrailSegment, LevelDefinition, TeleportPortal, GameItem, TronPlayerState, Projectile, Explosion, Bodyguard, DeathCause } from '../types/game';
import type { GamePlayer } from '../types/game';
import { PLAY_WIDTH, PLAY_HEIGHT, TICK_RATE } from './constants';
import { PixelGrid } from './PixelGrid';
import { ArenaDisplay, CanvasLayerSink } from './display/ArenaDisplay';
import { SOFT } from './display/settings';
import { PathTracker } from './display/SmoothLines';
import type { SmoothLinesData } from './display/SmoothLines';
import { SpriteAtlas } from '../sprites';
import { SPRITE_HASH } from './spriteHash';

import type { NetworkStats } from './session/GameSession';
import { DOOR_LENGTH, DOOR_THICKNESS, doorFrame } from './doors';
import type { DoorDefinition } from './doors';
import { HAND_SPRITE, underHand } from './hand';
import type { HandView } from './hand';

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
/** Width / height of the canvas: what a full-screen layout leaves beside it follows from this. */
export const CANVAS_ASPECT = CANVAS_WIDTH / CANVAS_HEIGHT;
const STATUS_WIDTH = 50;
const PLAYER_HEAD_SIZE = 1;
// Side panel, from the top of a player's 150 px: effect icon, robot head of a bot, weapon icon
const EFFECT_ICON_Y = 30;
const BOT_ICON_Y = 80;

/** How far the side panel of a dead player goes towards the grey panel (1 = all the way, as an empty slot) */
const DEAD_GREY = 0.7;
/** How light the grey panel is, against the strongest colour of each pixel of the coloured one */
const GREY_PANEL_LEVEL = 0.3;

export class TronRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  // Display bitmap of the arena (trails, walls) and the layers derived from it; kept
  // apart from the collision bitmap (design/display-layer.md)
  private readonly layers: CanvasLayerSink;
  private readonly display: ArenaDisplay;
  private lightBackground = false;  // The level's background is light: heads and tracers need dark on it
  private backgroundImage: HTMLImageElement | null = null;  // Display only, never a wall
  private backgroundCanvas: HTMLCanvasElement | null = null;  // The image at the display scale
  private backgroundKey = '';
  private levelHidden = false;  // True while a snapshot stands in for the level image

  // Automatic doors of the current level and their sprite strip (10 frames, stacked)
  private doors: readonly DoorDefinition[] = [];
  private doorImage: HTMLImageElement | null = null;

  // Player configs for rendering
  private players: GamePlayer[];
  // Keyboard hints next to the "this is you" sign of the countdown: not on touch layouts
  private readonly showKeys: boolean;
  // The arena alone, behind something else: no side panel and no overlays
  private readonly backdrop: boolean;
  // The gamepad of each player steered here, if any (`pad 2`), for the same sign
  private padLabels: ReadonlyMap<number, string> = new Map();

  // Sprite atlas for items/portals
  private spriteAtlas: SpriteAtlas | null = null;

  // Ridiculous death display - slots that died ridiculously this round
  private ridiculousDeathSlots: Set<SlotIndex> = new Set();
  // How each player died, recorded from this canvas (design/death-replays.md)
  private readonly replays = new DeathReplays<HTMLCanvasElement>(PLAY_WIDTH, PLAY_HEIGHT, (size) => {
    const image = document.createElement('canvas');
    image.width = size;
    image.height = size;
    return { image, ctx: image.getContext('2d')! };
  });

  // Why each player died this round (shown on the round summary)
  private deathCauses: Map<SlotIndex, { cause: DeathCause; by?: number }> = new Map();

  // Color blindness effect state
  private colorBlindnessFrames: number = 0;  // Remaining frames (used for color cycling and sprite position)
  private readonly COLOR_BLINDNESS_DURATION = 280;  // Must match TronGameState

  // White flash effect state (bomb-on-bomb collision)
  // 400ms solid white (28 frames) + 4 seconds fade (280 frames) = 308 frames total
  private whiteFlashFrames: number = 0;

  // Scratch canvas used to tint the trails during the color blindness effect
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;

  // The status panel as last drawn, and what it showed (see renderStatusPanel)
  private readonly sidebarCanvas: HTMLCanvasElement;
  private readonly sidebarCtx: CanvasRenderingContext2D;
  private sidebarKey = '';
  // Network games: who is watching and who changes seats next round (round summary)
  private audience: { spectators: number; joining: string[]; leaving: string[]; waiting: string[] } | null = null;

  // Resize handler (stored for cleanup)
  private readonly resizeHandler: () => void;

  /**
   * `backdrop`: the arena alone, as a picture behind something else (the main menu,
   * design/screen-layout.md): no side panel, no countdown, no table between rounds; the
   * caller sizes and places the canvas (`element`).
   */
  constructor(container: HTMLElement, players: GamePlayer[], fullscreen: boolean = false, backdrop: boolean = false) {
    this.players = players;
    this.showKeys = !fullscreen;
    this.backdrop = backdrop;

    // Create main canvas - scaled to fit viewport while keeping aspect ratio
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.imageRendering = 'pixelated';

    if (backdrop) {
      this.resizeHandler = () => { }; // Sized by the caller
    } else if (fullscreen) {
      // Mobile: fill container, CSS handles sizing
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.canvas.style.objectFit = 'contain';
      this.canvas.style.border = 'none';
      this.resizeHandler = () => { }; // No resize needed
    } else {
      // Desktop: scale with constraints; the whole screen when the container is in full
      // screen (design/full-screen.md)
      this.resizeHandler = () => {
        const full = fullscreenElement() === container;
        const maxW = full ? window.innerWidth : Math.min(window.innerWidth * 0.9, 1600);
        const maxH = full ? window.innerHeight : Math.min(window.innerHeight * 0.85, 1200);
        const s = Math.min(maxW / CANVAS_WIDTH, maxH / CANVAS_HEIGHT);
        this.canvas.style.border = full ? 'none' : '2px solid #333';
        this.canvas.style.width = `${CANVAS_WIDTH * s}px`;
        this.canvas.style.height = `${CANVAS_HEIGHT * s}px`;
      };
      this.resizeHandler();
      window.addEventListener('resize', this.resizeHandler);
      for (const type of FULLSCREEN_EVENTS) document.addEventListener(type, this.resizeHandler);
    }

    this.ctx = this.canvas.getContext('2d')!;

    container.appendChild(this.canvas);

    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx.imageSmoothingEnabled = false;

    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = PLAY_WIDTH;
    this.tintCanvas.height = PLAY_HEIGHT;
    this.tintCtx = this.tintCanvas.getContext('2d')!;

    this.sidebarCanvas = document.createElement('canvas');
    this.sidebarCanvas.width = STATUS_WIDTH;
    this.sidebarCanvas.height = CANVAS_HEIGHT;
    this.sidebarCtx = this.sidebarCanvas.getContext('2d')!;
    this.sidebarCtx.imageSmoothingEnabled = false;  // Like the main canvas

    this.layers = new CanvasLayerSink();
    this.display = new ArenaDisplay(PLAY_WIDTH, PLAY_HEIGHT, this.layers, SOFT);

    // Load sprite atlas asynchronously - rendering methods check isLoaded() and
    // gracefully skip drawing if sprites aren't ready yet. The countdown phase
    // provides enough time for loading before gameplay begins.
    void this.loadSprites();
  }

  // Load sprite atlas for items and portals
  private async loadSprites(): Promise<void> {
    try {
      this.spriteAtlas = new SpriteAtlas();
      await this.spriteAtlas.load(`${import.meta.env.BASE_URL}assets/sprites/items.${SPRITE_HASH}.json`);
    } catch (error) {
      console.error('Failed to load sprite atlas:', error);
    }
  }

  /** The canvas element, for a caller that places it itself (`backdrop`). */
  get element(): HTMLCanvasElement {
    return this.canvas;
  }

  /** The main canvas, for debug overlays drawn after `render` (origin = the arena's). */
  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  // Main render function
  render(
    round: TronRoundState, match: TronMatchState, fps?: number, networkStats?: NetworkStats,
    overlayTrails?: { color: string; segments: TrailSegment[] }[]
  ): void {
    // Background of the play area: black, or the level's display-only image
    const background = this.backgroundLayer();
    if (background) {
      this.ctx.drawImage(background, 0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    } else {
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, 0, PLAY_WIDTH, CANVAS_HEIGHT);
    }

    // Bring the derived layers up to date with the display bitmap
    this.display.flush();

    // Walls (and their shadow)
    this.ctx.drawImage(this.layers.levelCanvas, 0, 0, PLAY_WIDTH, PLAY_HEIGHT);

    // Draw trails (and their shade). During color blindness every trail is tinted with
    // one cycling colour
    let trails: HTMLCanvasElement = this.layers.trailCanvas;
    if (this.colorBlindnessFrames > 0) {
      const elapsed = this.COLOR_BLINDNESS_DURATION - this.colorBlindnessFrames;
      const colors = this.getColorBlindnessColors();
      const colorIndex = Math.floor(elapsed / 2) % colors.length;  // Change every 2 frames
      this.tintCtx.globalCompositeOperation = 'copy';
      this.tintCtx.drawImage(trails, 0, 0);
      this.tintCtx.globalCompositeOperation = 'source-in';
      this.tintCtx.fillStyle = colors[colorIndex]!;
      this.tintCtx.fillRect(0, 0, this.tintCanvas.width, this.tintCanvas.height);
      trails = this.tintCanvas;
    }
    this.ctx.drawImage(trails, 0, 0, PLAY_WIDTH, PLAY_HEIGHT);

    // Provisional trails (guest prediction): not part of the trail canvas
    if (overlayTrails) {
      // Without the shade: these pixels are replaced by confirmed trail within a few frames
      for (const { color, segments } of overlayTrails) {
        this.ctx.fillStyle = color;
        for (const seg of segments) this.ctx.fillRect(seg.x, seg.y, 1, 1);
      }
    }

    // Level doors cover the trails underneath
    if (this.doors.length > 0) this.drawDoors(doorFrame(round.doorTick ?? 0));

    // Draw teleport portals
    for (const portal of round.portals) {
      this.drawPortal(portal);
    }

    // Draw items
    for (const item of round.items) {
      if (item.active) {
        this.drawItem(item);
      }
    }

    // Draw projectiles
    for (const proj of round.projectiles) {
      this.drawProjectile(proj);
    }

    // Draw explosions
    for (const exp of round.explosions) {
      this.drawExplosion(exp);
    }

    // Draw bodyguards
    for (const bg of round.bodyguards) {
      this.drawBodyguard(bg);
    }

    // Draw player heads
    for (const playerState of round.players) {
      if (playerState.alive) {
        this.drawPlayerHead(
          Math.floor(playerState.x / 1000),
          Math.floor(playerState.y / 1000),
          playerState.slotIndex
        );
      }
    }

    // The dentist's hand goes over everything
    if (round.hand) this.drawHand(round.hand, round.players);

    // Draw color blindness crossing sprites
    if (this.colorBlindnessFrames > 0 && this.spriteAtlas?.isLoaded()) {
      const elapsed = this.COLOR_BLINDNESS_DURATION - this.colorBlindnessFrames;
      const progress = elapsed * 3;  // Speed of crossing (3 pixels per frame)

      // Top sprite: left to right at y=100
      const topX = progress - 100;  // Start off-screen left
      // ("Daltonismo" in Spanish, the original's; "Daltonism" otherwise: design/i18n.md)
      const banner = getLocale() === 'es' ? '' : '_en';
      this.spriteAtlas.draw(this.ctx, `color_blind_to_left${banner}`, topX, 100);

      // Bottom sprite: right to left at y=PLAY_HEIGHT-100
      const bottomX = PLAY_WIDTH - progress + 100;  // Start off-screen right
      this.spriteAtlas.draw(this.ctx, `color_blind_to_right${banner}`, bottomX, PLAY_HEIGHT - 100);
    }

    // Two bombs collided: the arena goes white and comes back (design/projectiles.md).
    // Not the side panel, and under the overlays, which stay readable
    const flash = whiteFlashAlpha(this.whiteFlashFrames);
    if (flash > 0) {
      this.ctx.fillStyle = `rgba(255, 255, 255, ${flash})`;
      this.ctx.fillRect(0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    }

    // Nothing but the arena behind the main menu
    if (this.backdrop) return;

    // The arena as it is now, for the replays of who dies (design/death-replays.md)
    if (round.phase !== 'countdown') {
      this.replays.record(this.canvas, round.players.map(p => ({
        slotIndex: p.slotIndex, x: Math.floor(p.x / 1000), y: Math.floor(p.y / 1000), alive: p.alive,
      })), round.phase === 'playing', performance.now());
    }

    // Draw status panel
    this.renderStatusPanel(round.players, match.gameMode);

    // Draw overlays based on phase
    switch (round.phase) {
      case 'countdown':
        this.drawCountdownOverlay(round.countdown);
        this.drawOwnPlayerSigns(round.players, round.countdown);
        break;
      case 'waiting_ready':
        this.drawWaitingReadyOverlay(match, round.roundWinner, round.players);
        break;
    }

    // Draw debug overlay (FPS + network stats)
    if (fps !== undefined) {
      this.ctx.font = '12px monospace';
      this.ctx.textAlign = 'left';
      this.ctx.textBaseline = 'top';

      // FPS with color coding
      this.ctx.fillStyle = fps < 60 ? '#f44' : fps < 68 ? '#ff0' : '#0f0';
      this.ctx.fillText(`${fps} FPS`, 4, 4);

      // Network stats (if available)
      if (networkStats) {
        const y = 18;
        // Format bitrates as KB/s
        const kbIn = (networkStats.bytesIn / 1024).toFixed(1);
        const kbOut = (networkStats.bytesOut / 1024).toFixed(1);

        // Lag with color coding (green < 50ms, yellow < 100ms, red >= 100ms)
        const lagColor = networkStats.lagMs < 50 ? '#0f0' : networkStats.lagMs < 100 ? '#ff0' : '#f44';
        this.ctx.fillStyle = lagColor;
        const predicted = networkStats.predictedTicks !== undefined ? `  Predicted: ${networkStats.predictedTicks} ticks` : '';
        this.ctx.fillText(`Lag: ${networkStats.lagMs}ms${predicted}`, 4, y);

        // Bitrate (cyan for data rates)
        this.ctx.fillStyle = '#0ff';
        this.ctx.fillText(`In: ${kbIn} KB/s  Out: ${kbOut} KB/s`, 4, y + 14);
      }
    }
  }

  // Full-screen text shown when there is no game state to draw yet
  /** A banner over the running game (e.g. the host went silent). */
  renderNotice(title: string, detail: string): void {
    const ctx = this.ctx;
    const midY = CANVAS_HEIGHT / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(0, midY - 50, PLAY_WIDTH, 100);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f44';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(title, PLAY_WIDTH / 2, midY - 14);
    ctx.fillStyle = '#ccc';
    ctx.font = '16px monospace';
    ctx.fillText(detail, PLAY_WIDTH / 2, midY + 18);
  }

  /** A line at the bottom of the arena, over the running game. */
  renderHint(text: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    ctx.strokeText(text, PLAY_WIDTH / 2, PLAY_HEIGHT - 18);
    ctx.fillStyle = '#ff0';
    ctx.fillText(text, PLAY_WIDTH / 2, PLAY_HEIGHT - 18);
    ctx.restore();
  }

  /** The players changed at a round start (design/spectators.md). */
  setPlayers(players: GamePlayer[]): void {
    this.players = players;
  }

  /** The gamepads of the players steered on this machine (design/gamepad.md). */
  setPadLabels(labels: ReadonlyMap<number, string>): void {
    this.padLabels = labels;
  }

  /** Who is watching, shown on the round summary; null in local games. */
  setAudience(audience: { spectators: number; joining: string[]; leaving: string[]; waiting: string[] } | null): void {
    this.audience = audience;
  }

  renderMessage(text: string): void {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.ctx.fillStyle = '#0ff';
    this.ctx.font = 'bold 24px monospace';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText(text, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
  }

  // Add trail segments to the display bitmap
  addTrailSegments(slotIndex: SlotIndex, segments: TrailSegment[]): void {
    const player = this.players.find(p => p.slotIndex === slotIndex);
    if (!player) return;
    this.display.addTrail(segments, player.color);
  }

  // Add border segments (lock borders effect): they become part of the level, not trails
  addBorderSegments(color: string, segments: TrailSegment[]): void {
    this.display.addLevel(segments, color);
  }

  // Follows the players to draw the path each one really took
  private readonly paths = new PathTracker(PLAY_WIDTH, PLAY_HEIGHT);

  /**
   * Once per simulated frame while playing: the stretch each player moved goes on the
   * display as a smooth line over the hard trail pixels (design/display-layer.md).
   */
  addPaths(players: readonly TronPlayerState[]): void {
    this.paths.update(players, (slot, ax, ay, bx, by) => {
      const color = this.players.find(p => p.slotIndex === slot)?.color;
      if (color) this.display.addPath(ax, ay, bx, by, color);
    });
  }

  // Clear all trails and restore level (for new round)
  clearTrails(): void {
    this.paths.reset();
    this.ridiculousDeathSlots.clear();
    this.replays.reset();
    this.deathCauses.clear();
    this.colorBlindnessFrames = 0;
    this.whiteFlashFrames = 0;
    // Also removes lock borders and level damage
    this.restoreLevel();
  }

  // Restore level to original state (for eraser): no trails, undamaged level
  restoreLevel(): void {
    this.levelHidden = false;
    this.display.restoreLevel();
  }

  // Clear a rectangle (top-left x,y; wraps around edges) from trails and level
  clearRect(x: number, y: number, w: number, h: number): void {
    this.display.clearRect(x, y, w, h);
  }

  // Clear the pixels along lines (tracer paths; they wrap around edges), given as a flat
  // [x0, y0, x1, y1, ...]
  clearLines(lines: readonly number[]): void {
    for (let i = 0; i + 3 < lines.length; i += 4) {
      this.display.clearLine(lines[i]!, lines[i + 1]!, lines[i + 2]!, lines[i + 3]!);
    }
  }

  // Paint a whole arena (joining a game in progress). The level image stays hidden
  // until the next round / eraser: the snapshot already contains what is left of it.
  paintArena(arena: PixelGrid, smoothLines?: SmoothLinesData): void {
    this.levelHidden = true;
    const trailColors = new Set(this.players.map(p => p.color.toLowerCase()));
    this.display.paintSnapshot(arena, color => trailColors.has(color.toLowerCase()));
    this.display.loadSmoothLines(smoothLines);
  }

  /** For tests: the replays there are, and how much of each's last frame is not black */
  replaySummary(): { slot: number; frames: number; lit: number }[] {
    return this.replays.replays().map((replay) => {
      const last = replay.frames[replay.frames.length - 1]!.canvas.image;
      const pixels = last.getContext('2d')!.getImageData(0, 0, last.width, last.height).data;
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 60) lit++;
      return { slot: replay.slot, frames: replay.frames.length, lit };
    });
  }

  // Remember why a player died, to show it on the round summary
  recordDeath(slotIndex: SlotIndex, cause: DeathCause, by?: number): void {
    this.deathCauses.set(slotIndex, { cause, by });
  }

  // Trigger ridiculous death display for a player
  triggerRidiculousDeath(slotIndex: SlotIndex): void {
    this.ridiculousDeathSlots.add(slotIndex);
  }

  // Update color blindness state from game state
  updateColorBlindness(frames: number): void {
    this.colorBlindnessFrames = frames;
  }

  // Update white flash state from game state
  updateWhiteFlash(frames: number): void {
    this.whiteFlashFrames = frames;
  }

  // Get color blindness color palette (all player colors regardless of game mode)
  private getColorBlindnessColors(): string[] {
    return [
      FFA_COLORS[0], FFA_COLORS[1], FFA_COLORS[2], FFA_COLORS[3],
      TEAM_COLORS.purple, TEAM_COLORS.brown
    ];
  }

  // Load a level and return its obstacle pixels (every non-black pixel). Nothing of the
  // level shows until all of it is there: see "Changing level in one frame" in
  // design/architecture.md
  async loadLevel(level: LevelDefinition): Promise<PixelGrid> {
    const load = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Failed to load level image: ${src}`));
      image.src = src;
    });
    const doors = level.doors ?? [];
    // The background and the doors are display only: a level can do without them
    const [img, background, doorImage] = await Promise.all([
      load(level.imagePath),
      level.backgroundPath ? load(level.backgroundPath).catch(() => null) : null,
      doors.length > 0 && !this.doorImage
        ? load(`${import.meta.env.BASE_URL}assets/levels/doors.png`).catch(() => null) : null,
    ]);

    // The obstacles are the pixels of the file, decoded here. Reading them back from a
    // canvas is not exact everywhere: Safari adds noise to canvas read-backs, which put
    // stray obstacles on black ground (see png.ts)
    let obstacles: PixelGrid | null = null;
    try {
      const response = await fetch(level.imagePath);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const decoded = await decodePng(new Uint8Array(await response.arrayBuffer()));
      if (decoded.width !== PLAY_WIDTH || decoded.height !== PLAY_HEIGHT) throw new Error('unexpected size');
      obstacles = PixelGrid.fromRgba(decoded.rgba);
    } catch (error) {
      console.warn(`Level ${level.id}: reading obstacles from the canvas instead (${String(error)})`);
    }
    if (!obstacles || this.checkCanvasReadback) {
      const fromCanvas = this.obstaclesFromCanvas(img);
      if (obstacles) this.canvasReadbackDifference = obstacles.differenceFrom(fromCanvas);
      else obstacles = fromCanvas;
    }
    // Everything is here: the new level replaces the old one in one go
    this.lightBackground = !!level.lightBackground;
    this.backgroundImage = background;   // Display only: never read for collisions
    this.doors = doors;
    if (doorImage) this.doorImage = doorImage;
    // The same grid is the collision bitmap of the level and the source of its display
    // cells (never a canvas read-back when the file can be decoded)
    this.display.setLevel(obstacles);
    // Not while a snapshot stands in for the level (it holds what is left of it)
    if (!this.levelHidden) this.display.restoreLevel(true);
    return obstacles;
  }

  /** `?perf=1`: also read the level back from a canvas and count how far off it is. */
  checkCanvasReadback = false;
  /** Pixels that are an obstacle in only one of file and canvas read-back (last level). */
  canvasReadbackDifference: number | null = null;

  // Fallback (no DecompressionStream, unusual PNG): the image as a canvas reports it
  private obstaclesFromCanvas(img: HTMLImageElement): PixelGrid {
    const scratch = document.createElement('canvas');
    scratch.width = PLAY_WIDTH;
    scratch.height = PLAY_HEIGHT;
    const scratchCtx = scratch.getContext('2d', { willReadFrequently: true })!;
    scratchCtx.drawImage(img, 0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    return PixelGrid.fromRgba(scratchCtx.getImageData(0, 0, PLAY_WIDTH, PLAY_HEIGHT).data);
  }

  // The level's background image at the scale of the backing store (opaque), so that
  // drawing it every frame is a plain copy; null when the level has none (black)
  private backgroundLayer(): HTMLCanvasElement | null {
    const image = this.backgroundImage;
    if (!image || !image.complete || image.naturalWidth === 0) return null;
    const key = image.src;
    if (this.backgroundKey !== key || !this.backgroundCanvas) {
      const canvas = this.backgroundCanvas ?? document.createElement('canvas');
      canvas.width = PLAY_WIDTH;
      canvas.height = PLAY_HEIGHT;
      const ctx = canvas.getContext('2d', { alpha: false })!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      this.backgroundCanvas = canvas;
      this.backgroundKey = key;
    }
    return this.backgroundCanvas;
  }

  // The dentist's hand hides what is under it, unless a player is there
  private drawHand(hand: HandView, players: TronPlayerState[]): void {
    if (!this.spriteAtlas?.isLoaded()) return;
    const ctx = this.ctx;
    const covering = players.some(p => p.alive && underHand(hand, Math.floor(p.x / 1000), Math.floor(p.y / 1000)));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    ctx.clip();
    if (covering) ctx.globalAlpha = 0.45;
    this.spriteAtlas.draw(ctx, 'dentist_hand', hand.x, hand.y, {
      anchorX: HAND_SPRITE.tipX / HAND_SPRITE.width,
      anchorY: HAND_SPRITE.tipY / HAND_SPRITE.height,
    });
    ctx.restore();
  }

  private drawDoors(frame: number): void {
    const img = this.doorImage;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const ctx = this.ctx;
    ctx.save();
    // Edge doors are half outside the play area
    ctx.beginPath();
    ctx.rect(0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    ctx.clip();
    for (const door of this.doors) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.translate(door.x, door.y);
      if (door.vertical) ctx.transform(0, 1, 1, 0, 0, 0); // Swap axes: the sprite is symmetric
      ctx.drawImage(
        img, 0, frame * DOOR_THICKNESS, DOOR_LENGTH, DOOR_THICKNESS,
        -DOOR_LENGTH / 2, -DOOR_THICKNESS / 2, DOOR_LENGTH, DOOR_THICKNESS
      );
    }
    ctx.restore();
  }

  // Draw a teleport portal (both endpoints with wrap-around)
  private drawPortal(portal: TeleportPortal): void {
    if (!this.spriteAtlas?.isLoaded()) return;

    // Get the animation frame name (portal_01 to portal_30)
    const frameNum = String(portal.animFrame + 1).padStart(2, '0');
    const frameName = `portal_${frameNum}`;

    // Draw both endpoints with wrap-around rendering
    this.spriteAtlas.drawWrapped(
      this.ctx,
      frameName,
      portal.x1,
      portal.y1,
      PLAY_WIDTH,
      PLAY_HEIGHT
    );

    this.spriteAtlas.drawWrapped(
      this.ctx,
      frameName,
      portal.x2,
      portal.y2,
      PLAY_WIDTH,
      PLAY_HEIGHT
    );
  }

  // Draw an item on the play area
  private drawItem(item: GameItem): void {
    if (!this.spriteAtlas?.isLoaded()) return;

    // Mystery items show the random_item sprite instead of their actual sprite
    const spriteName = item.mystery ? 'random_item' : item.sprite;

    // Draw with wrap-around rendering using sprite name directly
    this.spriteAtlas.drawWrapped(
      this.ctx,
      spriteName,
      item.x,
      item.y,
      PLAY_WIDTH,
      PLAY_HEIGHT
    );
  }

  // Draw a projectile (bullet, tracer, or bomb)
  private drawProjectile(proj: Projectile): void {
    const x = Math.floor(proj.x / 1000);
    const y = Math.floor(proj.y / 1000);

    if (proj.type === 'tracer') {
      this.drawTracer(x, y);
    } else if (proj.type === 'bomb') {
      // Bomb: use directional sprites (bomb_0, bomb_30, bomb_60, bomb_90)
      if (!this.spriteAtlas?.isLoaded()) return;
      // Snap direction to nearest 30° increment (0, 30, 60, 90)
      // Then use the sprite for that angle
      const normalizedDir = ((proj.direction % 360) + 360) % 360;
      const snappedAngle = Math.round(normalizedDir / 30) * 30;
      // Map to available sprites (0, 30, 60, 90 then repeat with rotation)
      const baseAngle = snappedAngle % 120;
      const rotation = (Math.floor(snappedAngle / 120) * 120 * Math.PI) / 180;
      const spriteName = `bomb_${baseAngle}`;
      this.spriteAtlas.drawWrapped(this.ctx, spriteName, x, y, PLAY_WIDTH, PLAY_HEIGHT, {
        rotation,
      });
    } else {
      // Bullet: use sprite with rotation
      if (!this.spriteAtlas?.isLoaded()) return;
      const rotation = (proj.direction * Math.PI) / 180;
      this.spriteAtlas.drawWrapped(this.ctx, 'bullet', x, y, PLAY_WIDTH, PLAY_HEIGHT, {
        rotation,
      });
    }
  }

  // Tracer: a single white pixel (black on a light level, where white would not show)
  private drawTracer(x: number, y: number): void {
    this.ctx.fillStyle = this.lightBackground ? '#000' : '#fff';
    this.ctx.fillRect(x, y, 1, 1);
  }

  // Draw an explosion animation
  private drawExplosion(exp: Explosion): void {
    if (!this.spriteAtlas?.isLoaded()) return;

    const frameNum = String(exp.frame + 1).padStart(2, '0');
    const frameName = `explosion_${frameNum}`;

    const scale = exp.scale ?? 0.2;
    this.spriteAtlas.drawWrapped(
      this.ctx,
      frameName,
      exp.x,
      exp.y,
      PLAY_WIDTH,
      PLAY_HEIGHT,
      { scale }
    );
  }

  // Draw a bodyguard orbiting entity
  private drawBodyguard(bg: Bodyguard): void {
    if (!this.spriteAtlas?.isLoaded()) return;

    const x = Math.floor(bg.x / 1000);
    const y = Math.floor(bg.y / 1000);

    this.spriteAtlas.drawWrapped(
      this.ctx,
      'bodyguard',
      x,
      y,
      PLAY_WIDTH,
      PLAY_HEIGHT
    );
  }

  // A head is a solid white pixel — the pixel the player is on — with a faint glow that
  // twinkles like a star: the four pixels beside it, fainter corners, and now and then a
  // glint one pixel further out. Two waves out of step (and different for each player)
  // keep it irregular. Not an obstacle. On a light level the glow is dark instead, so
  // that the white pixel shows on it.
  private drawPlayerHead(x: number, y: number, slot: number): void {
    const ctx = this.ctx;
    const t = performance.now() / 1000;
    const a = 0.5 + 0.5 * Math.sin(t * 5.3 + slot * 2.1);
    const b = 0.5 + 0.5 * Math.sin(t * 3.1 + slot * 3.7);
    const boost = this.lightBackground ? 1.6 : 1;
    const rgb = this.lightBackground ? '0, 0, 0' : '255, 255, 255';
    const beside = (0.2 + 0.25 * a) * boost;
    const corner = (0.04 + 0.1 * b) * boost;
    const glint = Math.max(0, a * b - 0.6) * 0.8 * boost;

    ctx.fillStyle = `rgba(${rgb}, ${beside.toFixed(3)})`;
    ctx.fillRect(x - 1, y, 1, 1);
    ctx.fillRect(x + 1, y, 1, 1);
    ctx.fillRect(x, y - 1, 1, 1);
    ctx.fillRect(x, y + 1, 1, 1);
    ctx.fillStyle = `rgba(${rgb}, ${corner.toFixed(3)})`;
    ctx.fillRect(x - 1, y - 1, 1, 1);
    ctx.fillRect(x + 1, y - 1, 1, 1);
    ctx.fillRect(x - 1, y + 1, 1, 1);
    ctx.fillRect(x + 1, y + 1, 1, 1);
    if (glint > 0) {
      ctx.fillStyle = `rgba(${rgb}, ${glint.toFixed(3)})`;
      ctx.fillRect(x - 2, y, 1, 1);
      ctx.fillRect(x + 2, y, 1, 1);
      ctx.fillRect(x, y - 2, 1, 1);
      ctx.fillRect(x, y + 2, 1, 1);
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, PLAYER_HEAD_SIZE, PLAYER_HEAD_SIZE);
  }

  // The status panel changes about once a second (the timers), so it is kept on its own
  // canvas and only redrawn when what it shows changes.
  private renderStatusPanel(playerStates: TronPlayerState[], gameMode: GameMode): void {
    const key = this.statusPanelKey(playerStates, gameMode);
    if (key !== this.sidebarKey) {
      this.sidebarKey = key;
      this.sidebarCtx.clearRect(0, 0, STATUS_WIDTH, CANVAS_HEIGHT);
      this.drawStatusPanel(this.sidebarCtx, playerStates, gameMode);
    }
    this.ctx.drawImage(this.sidebarCanvas, PLAY_WIDTH, 0);
  }

  // Everything the status panel shows, as a string
  private statusPanelKey(playerStates: TronPlayerState[], gameMode: GameMode): string {
    let key = `${this.spriteAtlas?.isLoaded() ? 1 : 0}${gameMode}`;
    for (let i = 0; i < 4; i++) {
      const slotIndex = i as SlotIndex;
      const state = playerStates.find(p => p.slotIndex === slotIndex);
      if (!state || !this.players.some(p => p.slotIndex === slotIndex)) {
        key += '|-';
        continue;
      }
      const bot = botOf(this.players.find(p => p.slotIndex === slotIndex)!);
      key += `|${state.alive ? 1 : 0}${this.ridiculousDeathSlots.has(slotIndex) ? 'r' : ''}${bot ?? ''}${state.mood ?? ''}`;
      const effect = state.activeEffects?.[0];
      if (effect) key += `,${effect.sprite}:${Math.ceil(effect.remainingFrames / TICK_RATE)}`;
      const weapon = state.equippedWeapon;
      if (weapon) {
        key += `,${weapon.sprite}:${weapon.remainingFrames !== undefined ? Math.ceil(weapon.remainingFrames / TICK_RATE) : weapon.ammo}`;
      }
    }
    return key;
  }

  // The side panel in grey: every pixel a share of its strongest colour, so that the
  // four slots are the same dark grey with the texture of each. Made once per panel.
  private readonly greyPanels = new Map<string, HTMLCanvasElement>();
  private greyPanel(sprite: string): HTMLCanvasElement | null {
    const known = this.greyPanels.get(sprite);
    if (known || !this.spriteAtlas?.isLoaded()) return known ?? null;
    const canvas = document.createElement('canvas');
    canvas.width = STATUS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d')!;
    this.spriteAtlas.draw(ctx, sprite, STATUS_WIDTH / 2, CANVAS_HEIGHT / 2);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const level = Math.round(Math.max(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!) * GREY_PANEL_LEVEL);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = level;
    }
    ctx.putImageData(image, 0, 0);
    this.greyPanels.set(sprite, canvas);
    return canvas;
  }

  private drawStatusPanel(ctx: CanvasRenderingContext2D, playerStates: TronPlayerState[], gameMode: GameMode): void {
    const panelX = 0;
    const slotHeight = CANVAS_HEIGHT / 4;

    // Draw sidebar background sprite (50x600, covers all 4 slots)
    if (this.spriteAtlas?.isLoaded()) {
      this.spriteAtlas.draw(
        ctx,
        // Team colours in team mode (design/teams.md)
        gameMode === 'team' ? 'sidebar_team' : 'sidebar',
        panelX + STATUS_WIDTH / 2,
        CANVAS_HEIGHT / 2
      );
    }

    const greyPanel = this.greyPanel(gameMode === 'team' ? 'sidebar_team' : 'sidebar');

    for (let i = 0; i < 4; i++) {
      const y = i * slotHeight;
      const slotIndex = i as SlotIndex;
      const player = this.players.find(p => p.slotIndex === slotIndex);
      const playerState = playerStates.find(p => p.slotIndex === slotIndex);

      // The panel of a slot nobody plays in is the grey one: the same texture, the same
      // grey whatever the colour was. That of a dead player goes most of the way there:
      // some of its colour is left, enough to tell whose it was
      const grey = !player || !playerState ? 1 : playerState.alive ? 0 : DEAD_GREY;
      if (grey > 0 && greyPanel) {
        ctx.save();
        ctx.globalAlpha = grey;
        ctx.drawImage(greyPanel, 0, y, STATUS_WIDTH, slotHeight, panelX, y, STATUS_WIDTH, slotHeight);
        ctx.restore();
      }

      // A ridiculous death covers the slot (50x150) and replaces what it showed, except
      // the robot head, which goes on top of it
      const ridiculous = !!player && !!playerState && this.ridiculousDeathSlots.has(slotIndex) &&
        !!this.spriteAtlas?.isLoaded();
      if (ridiculous) {
        // The original's sign in Spanish; in English one drawn like it (design/i18n.md)
        this.spriteAtlas!.draw(ctx, getLocale() === 'es' ? 'ridiculous_death' : 'dumb_death', panelX + STATUS_WIDTH / 2, y + slotHeight / 2);
      }

      // A robot head marks a bot, one face per difficulty; it goes grey with the panel
      const bot = player && botOf(player);
      if (bot && playerState && this.spriteAtlas?.isLoaded()) {
        // ...and per mood while it drives (design/local-and-ai.md, "Moods")
        const face = playerState.mood ? `bot_${bot}_${playerState.mood}` : `bot_${bot}`;
        // (where the browser cannot filter, the head keeps its colours)
        ctx.save();
        if (grey > 0) ctx.filter = `grayscale(${grey})`;
        this.spriteAtlas.draw(ctx, face, panelX + STATUS_WIDTH / 2, y + BOT_ICON_Y);
        ctx.restore();
      }

      if (player && playerState) {
        const centerX = panelX + STATUS_WIDTH / 2;

        if (ridiculous) continue;   // Nothing else is shown in this slot

        const hasWeapon = !!playerState.equippedWeapon;
        const hasEffect = playerState.activeEffects && playerState.activeEffects.length > 0;

        // Layout: effect on top half, weapon on bottom half
        // Draw active effect icon and timer (top half)
        if (hasEffect) {
          const effect = playerState.activeEffects[0];
          if (effect && this.spriteAtlas?.isLoaded()) {
            // Draw effect sidebar icon (uses _sidebar sprite)
            this.spriteAtlas.draw(
              ctx,
              effect.sprite + '_sidebar',
              centerX,
              y + EFFECT_ICON_Y
            );
            // Draw remaining seconds below icon
            const remainingSecs = Math.ceil(effect.remainingFrames / TICK_RATE);
            this.drawPanelText(ctx, `${remainingSecs}s`, centerX, y + EFFECT_ICON_Y + 22);
          }
        }

        // Draw equipped weapon icon and ammo (bottom half)
        if (hasWeapon && playerState.equippedWeapon && this.spriteAtlas?.isLoaded()) {
          // Draw weapon sidebar icon (uses _sidebar sprite)
          this.spriteAtlas.draw(
            ctx,
            playerState.equippedWeapon.sprite + '_sidebar',
            centerX,
            y + slotHeight * 0.75
          );
          // Draw ammo/time below icon
          const { ammo, remainingFrames } = playerState.equippedWeapon;
          if (remainingFrames !== undefined) {
            // Time-based weapon: show seconds
            this.drawPanelText(ctx, `${Math.ceil(remainingFrames / TICK_RATE)}s`, centerX, y + slotHeight * 0.75 + 22);
          } else if (ammo !== undefined && ammo > 1) {
            // Shot-based weapon: show ammo count (skip single-use)
            this.drawPanelText(ctx, String(ammo), centerX, y + slotHeight * 0.75 + 22);
          }
        }

      }
    }
  }

  // Seconds or ammunition under an icon: white with a black edge, readable on every
  // panel colour (black alone was lost on the blue one)
  private drawPanelText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, x, y);
  }

  private drawCountdownOverlay(countdown: number): void {
    // Semi-transparent overlay
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    this.ctx.fillRect(0, 0, PLAY_WIDTH, CANVAS_HEIGHT);

    // Countdown number
    const displayNum = Math.ceil(countdown);
    const text = displayNum > 0 ? String(displayNum) : t('arena.go');

    this.ctx.fillStyle = '#0ff';
    this.ctx.font = 'bold 120px monospace';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.shadowColor = '#0ff';
    this.ctx.shadowBlur = 20;
    this.ctx.fillText(text, PLAY_WIDTH / 2, CANVAS_HEIGHT / 2);
    this.ctx.shadowBlur = 0;
  }

  /**
   * During the countdown: a rotating sign around every player steered on this machine, so
   * that one finds oneself before the round starts, with the name when there are several
   * and, on a keyboard, the keys.
   */
  private drawOwnPlayerSigns(players: readonly TronPlayerState[], countdown: number): void {
    const own = this.players.filter(p => p.control.type === 'local');
    if (own.length === 0) return;
    const ctx = this.ctx;
    const spin = -countdown * Math.PI * 1.5;                       // 3/4 of a turn per second
    const radius = 15 + 3 * Math.sin(countdown * Math.PI * 2);     // ...and breathing
    ctx.save();
    // (the arena only: a sign near the right edge must not spill over the status panel)
    ctx.beginPath();
    ctx.rect(0, 0, PLAY_WIDTH, PLAY_HEIGHT);
    ctx.clip();
    for (const config of own) {
      const state = players.find(p => p.slotIndex === config.slotIndex);
      if (!state?.alive) continue;
      const x = Math.floor(state.x / 1000) + 0.5;
      const y = Math.floor(state.y / 1000) + 0.5;

      // Three arcs going round, in the player's colour over a dark edge
      ctx.lineCap = 'round';
      for (const [width, style] of [[5, 'rgba(0, 0, 0, 0.7)'], [2.5, config.color]] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = style;
        for (let k = 0; k < 3; k++) {
          const from = spin + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(x, y, radius, from, from + Math.PI * 0.42);
          ctx.stroke();
        }
      }
      // Which way it will go
      const heading = (state.direction * Math.PI) / 180;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(heading) * (radius + 12), y + Math.sin(heading) * (radius + 12));
      ctx.lineTo(x + Math.cos(heading + 0.35) * (radius + 4), y + Math.sin(heading + 0.35) * (radius + 4));
      ctx.lineTo(x + Math.cos(heading - 0.35) * (radius + 4), y + Math.sin(heading - 0.35) * (radius + 4));
      ctx.closePath();
      ctx.fill();

      // "YOU" (the name if several play here) and the keys, on the side with more room
      const scheme = config.control.type === 'local' ? CONTROL_SCHEMES[config.control.scheme] : null;
      const lines = [own.length > 1 ? config.nickname : t('arena.you')];
      if (this.showKeys && scheme) lines.push(...scheme.label.split(' · '));
      const pad = this.padLabels.get(config.slotIndex);
      if (pad) lines.push(pad.toUpperCase());
      const below = y < PLAY_HEIGHT / 2;
      ctx.font = 'bold 13px monospace';
      ctx.textBaseline = 'middle';
      const width = Math.max(...lines.map(line => ctx.measureText(line).width));
      const left = x < PLAY_WIDTH / 2;
      ctx.textAlign = left ? 'left' : 'right';
      const tx = Math.max(6 + (left ? 0 : width), Math.min(PLAY_WIDTH - 6 - (left ? width : 0), left ? x - 10 : x + 10));
      lines.forEach((line, i) => {
        const ty = below ? y + radius + 24 + i * 16 : y - radius - 24 - (lines.length - 1 - i) * 16;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.strokeText(line, tx, ty);
        ctx.fillStyle = i === 0 ? config.color : '#ddd';
        ctx.fillText(line, tx, ty);
      });
    }
    ctx.restore();
  }

  private drawWaitingReadyOverlay(
    match: TronMatchState, roundWinner: SlotIndex | 'draw' | null, states: readonly TronPlayerState[],
  ): void {
    // Lighter overlay
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    this.ctx.fillRect(0, 0, PLAY_WIDTH, CANVAS_HEIGHT);
    // A darker patch behind the scores, fading out so it has no edge (design/display-layer.md)
    this.ctx.save();
    // (not over the side panel)
    this.ctx.beginPath();
    this.ctx.rect(0, 0, PLAY_WIDTH, CANVAS_HEIGHT);
    this.ctx.clip();
    this.ctx.translate(PLAY_WIDTH / 2, CANVAS_HEIGHT / 2 + 20);
    this.ctx.scale(PLAY_WIDTH * 0.62, CANVAS_HEIGHT * 0.52);
    const patch = this.ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    patch.addColorStop(0, 'rgba(0, 0, 0, 0.8)');
    patch.addColorStop(0.55, 'rgba(0, 0, 0, 0.8)');
    patch.addColorStop(0.8, 'rgba(0, 0, 0, 0.35)');
    patch.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.ctx.fillStyle = patch;
    this.ctx.fillRect(-1, -1, 2, 2);
    this.ctx.restore();

    // Title - show round number
    this.ctx.fillStyle = '#0ff';
    this.ctx.font = 'bold 36px monospace';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    const title = match.currentRound > 1 ? t('round.title', { n: match.currentRound }) : t('round.getReady');
    const team = match.gameMode === 'team';
    // With replays under the table, everything moves up to make room
    const replays = this.replays.replays();
    // (more in team mode, whose table starts lower: the spectators' lines must fit below)
    const mid = CANVAS_HEIGHT / 2 - (replays.length > 0 ? (team ? 95 : 70) : 0);
    // In team mode the team scores are the headline, and the table moves down
    const shift = team ? 35 : 0;
    this.ctx.fillText(title, PLAY_WIDTH / 2, mid - 100 - shift);
    const teamScores = [0, 1].map(t =>
      this.players.reduce((sum, p) => sum + (p.slotIndex % 2 === t ? match.scores[p.slotIndex] || 0 : 0), 0));
    if (team) this.drawTeamScores(teamScores, roundWinner, mid - 45 - shift);

    // Column positions - more room for nicknames
    const winsX = PLAY_WIDTH / 2 - 200;
    const mrX = PLAY_WIDTH / 2 - 160;
    const nicknameX = PLAY_WIDTH / 2 - 120;
    const statusX = PLAY_WIDTH / 2 + 140;
    const maxNicknameWidth = 240; // More width for nicknames

    // Headers
    this.ctx.fillStyle = '#888';
    this.ctx.font = 'bold 14px monospace';
    this.ctx.textBaseline = 'alphabetic';
    const headerY = mid - 55 + shift;
    this.ctx.textAlign = 'right';
    this.ctx.fillText(t('round.wins'), winsX, headerY);
    this.ctx.fillText(t('round.mr'), mrX, headerY);
    this.ctx.textAlign = 'left';
    this.ctx.fillText(t('round.player'), nicknameX, headerY);

    // Player scores and ready status
    const startY = mid - 30 + shift;

    // Sort players by score (descending), then by ridiculous deaths (ascending) to break ties
    // In team mode: grouped by team, the leading team first
    const sortedPlayers = [...this.players].sort((a, b) => {
      if (team && a.slotIndex % 2 !== b.slotIndex % 2) {
        const lead = teamScores[b.slotIndex % 2]! - teamScores[a.slotIndex % 2]!;
        return lead !== 0 ? lead : (a.slotIndex % 2) - (b.slotIndex % 2);
      }
      const scoreA = match.scores[a.slotIndex] || 0;
      const scoreB = match.scores[b.slotIndex] || 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      // Fewer ridiculous deaths is better
      const mrA = match.ridiculousDeath?.[a.slotIndex] || 0;
      const mrB = match.ridiculousDeath?.[b.slotIndex] || 0;
      return mrA - mrB;
    });

    sortedPlayers.forEach((player, i) => {
      const isReady = match.playersReady.includes(player.slotIndex);
      const score = match.scores[player.slotIndex] || 0;
      const mr = match.ridiculousDeath?.[player.slotIndex] || 0;
      const y = startY + i * 35;
      // Cup for those still standing on the winning side (design/teams.md)
      const alive = states.find(p => p.slotIndex === player.slotIndex)?.alive ?? false;
      const badge = roundBadge(player.slotIndex, alive, roundWinner, match.gameMode);

      // Wins (score)
      this.ctx.fillStyle = '#ff0';
      this.ctx.font = 'bold 20px monospace';
      this.ctx.textAlign = 'right';
      this.ctx.fillText(String(score), winsX, y);

      // MR count
      this.ctx.fillStyle = mr > 0 ? '#f44' : '#666';
      this.ctx.fillText(String(mr), mrX, y);

      // Nickname with win/lose emoji (truncated with ellipsis if too long)
      this.ctx.fillStyle = player.color;
      this.ctx.font = '20px monospace';
      this.ctx.textAlign = 'left';

      // Add emoji prefix if there was a round result
      const emoji = badge === 'cup' ? '🏆 ' : badge === 'skull' ? '💀 ' : '';
      let nickname = emoji + player.nickname;
      while (this.ctx.measureText(nickname).width > maxNicknameWidth && nickname.length > emoji.length + 3) {
        nickname = nickname.slice(0, -1);
      }
      if (nickname !== emoji + player.nickname) {
        nickname = nickname.slice(0, -2) + '…';
      }
      this.ctx.fillText(nickname, nicknameX, y);

      // How the player died this round and who did it, under the name itself (the
      // emoji in front of it is not the same width everywhere)
      const death = this.deathCauses.get(player.slotIndex);
      if (death && roundWinner !== null) {
        const killer = death.by === undefined ? null
          : this.players.find(p => p.slotIndex === death.by)?.nickname ?? null;
        const label = describeDeath(death.cause, killer, death.by === player.slotIndex, death.by === NO_OWNER);
        const indent = this.ctx.measureText(emoji).width;
        this.ctx.fillStyle = '#777';
        this.ctx.font = '11px monospace';
        this.ctx.fillText(label, nicknameX + indent, y + 13);
        this.ctx.font = '20px monospace';
      }

      // Ready status
      const statusText = isReady ? t('round.ready') : t('round.waiting');
      this.ctx.fillStyle = isReady ? '#0f0' : '#666';
      this.ctx.textAlign = 'left';
      this.ctx.fillText(statusText, statusX, y);
    });

    // Instructions
    this.ctx.fillStyle = '#888';
    this.ctx.font = '16px monospace';
    this.ctx.textAlign = 'center';
    const instructionY = startY + this.players.length * 35 + 40;
    if (match.forcing !== undefined) this.ctx.fillStyle = '#ff0';
    this.ctx.fillText(match.forcing !== undefined ? t('round.forcing', { n: match.forcing })
      : t(roundWinner === null ? 'round.pressFirst' : 'round.pressAgain'), PLAY_WIDTH / 2, instructionY);

    // How those who died did, in the order they died (design/death-replays.md)
    const GAP = 14;
    const replaysY = instructionY + 20;
    const images = framesAt(replays, this.replays.playhead(performance.now()));
    replays.forEach((replay, i) => {
      const x = Math.round(PLAY_WIDTH / 2 - (replays.length * (REPLAY_SIZE + GAP) - GAP) / 2 + i * (REPLAY_SIZE + GAP));
      this.ctx.drawImage(images[i]!, x, replaysY);
      if (this.ridiculousDeathSlots.has(replay.slot as SlotIndex)) {
        // Written up the left side, in red
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        this.ctx.fillRect(x, replaysY, 14, REPLAY_SIZE);
        this.ctx.save();
        this.ctx.translate(x + 7, replaysY + REPLAY_SIZE / 2);
        this.ctx.rotate(-Math.PI / 2);
        this.ctx.fillStyle = '#f33';
        this.ctx.font = 'bold 10px monospace';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(t('round.ridiculous'), 0, 0, REPLAY_SIZE - 4);
        this.ctx.restore();
      }
      this.ctx.strokeStyle = this.players.find(p => p.slotIndex === replay.slot)?.color ?? '#888';
      this.ctx.lineWidth = 2;
      this.ctx.strokeRect(x - 1, replaysY - 1, REPLAY_SIZE + 2, REPLAY_SIZE + 2);
    });
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'alphabetic';
    const audienceY = replays.length > 0 ? replaysY + REPLAY_SIZE + 24 : instructionY + 30;

    // Spectators, and who changes seats when the next round starts (design/spectators.md)
    const audience = this.audience;
    if (audience) {
      const list = (names: string[]): string => names.length > 2
        ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : (names.length === 2 ? t('round.and', { a: names[0]!, b: names[1]! }) : names.join(''));
      const lines: { text: string; color: string }[] = [];
      if (audience.spectators > 0) lines.push({ text: t('round.watching', { n: audience.spectators }), color: '#8cf' });
      if (audience.joining.length > 0) {
        lines.push({ text: t(audience.joining.length > 1 ? 'round.joins.many' : 'round.joins.one', { names: list(audience.joining) }), color: '#0c8' });
      }
      if (audience.leaving.length > 0) {
        lines.push({ text: t(audience.leaving.length > 1 ? 'round.leaves.many' : 'round.leaves.one', { names: list(audience.leaving) }), color: '#c84' });
      }
      if (audience.waiting.length > 0) {
        lines.push({ text: t('round.waitingSeat', { names: list(audience.waiting) }), color: '#888' });
      }
      this.ctx.font = '14px monospace';
      lines.forEach((line, i) => {
        this.ctx.fillStyle = line.color;
        this.ctx.fillText(line.text, PLAY_WIDTH / 2, audienceY + i * 20, PLAY_WIDTH - 40);
      });
    }
  }

  // The headline between rounds of a team game: PURPLE 5 : 3 BROWN
  private drawTeamScores(scores: number[], roundWinner: SlotIndex | 'draw' | null, y: number): void {
    const centerX = PLAY_WIDTH / 2;
    const won = (t: number): boolean => roundWinner !== null && roundWinner !== 'draw' && roundWinner % 2 === t;
    this.ctx.save();
    this.ctx.textBaseline = 'middle';
    this.ctx.font = 'bold 40px monospace';
    this.ctx.textAlign = 'center';
    this.ctx.fillStyle = '#888';
    this.ctx.fillText(':', centerX, y - 3);

    const sides = [
      { t: 0, align: 'right' as const, dir: -1 },
      { t: 1, align: 'left' as const, dir: 1 },
    ];
    for (const { t, align, dir } of sides) {
      const color = getSlotColor('team', t as SlotIndex);
      this.ctx.textAlign = align;
      this.ctx.shadowColor = color;
      this.ctx.shadowBlur = 12;
      this.ctx.fillStyle = '#fff';
      this.ctx.font = 'bold 44px monospace';
      this.ctx.fillText(String(scores[t] ?? 0), centerX + dir * 24, y);
      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = color;
      this.ctx.font = 'bold 22px monospace';
      const name = i18n(t === 0 ? 'team.purple.short' : 'team.brown.short');
      const label = won(t) ? (dir < 0 ? `🏆 ${name}` : `${name} 🏆`) : name;
      this.ctx.fillText(label, centerX + dir * 90, y);
    }
    this.ctx.restore();
  }

  // Clean up
  destroy(): void {
    window.removeEventListener('resize', this.resizeHandler);
    for (const type of FULLSCREEN_EVENTS) document.removeEventListener(type, this.resizeHandler);
    this.canvas.remove();
  }
}
