// Network lobby screen: seats, settings, chat, and the hand-over to the game.
// The room logic lives in RoomConnection; see design/networking.md.

import { t } from '../i18n';
import type { Screen, ScreenManager, LobbyOptions, GameRoomInfo } from './ScreenManager';
import { RoomConnection, generateRoomCode } from '../network/RoomConnection';
import type { PeerDiagnostics, RoomStatus } from '../network/RoomConnection';
import { DEBUG_LAG, LaggedTransport } from '../network/LaggedTransport';
import { MAX_GUESTS, MAX_NAME_LENGTH, MAX_WATCHERS } from '../network/roomLogic';
import { isTouchDevice } from '../game/input/InputManager';
import type { LobbyState, SlotIndex, GameMode } from '../types/lobby';
import { getSlotColor, canStartGame, getFilledSlotCount } from '../types/lobby';
import type { BotDifficulty } from '../types/game';
import { bindLevelPicker, levelPickerHtml } from './levelPicker';
import type { GameSession } from '../game/session/GameSession';
import { createHostSession } from '../game/session/WorkerHostSession';
import { GuestSession } from '../game/session/GuestSession';
import { escapeHtml } from '../util/html';
import { bindHowToPlay, howToPlayButton } from './HowToPlay';
import { disableRelay, enableRelay, relayState } from '../network/relay';
import type { RelayState } from '../network/relay';
import { qrSvg } from '../util/qr';
import { peopleBucket, track } from '../util/stats';
import { tournamentActionHtml, tournamentOptionsHtml, tournamentPanelHtml } from './tournamentViews';
import { PlacementTracker } from '../tournament/placements';
import { MAX_ROUNDS, namesLocked } from '../tournament/tournamentLogic';
import type { TableReport } from '../tournament/tournamentLogic';
import type { TableSeat } from '../network/RoomConnection';
import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';

const botLevel = (level: 'easy' | 'normal' | 'hard'): string =>
  t(level === 'easy' ? 'lobby.botEasy' : level === 'hard' ? 'lobby.botHard' : 'lobby.botNormal');

const NICKNAME_KEY = 'teratron-nickname';
const DIAGNOSTICS_INTERVAL_MS = 2000;

function generateNickname(): string {
  return uniqueNamesGenerator({
    dictionaries: [adjectives, animals],
    separator: '',
    style: 'capital',
    length: 2,
  });
}

// A table that has stopped stays on screen this long (design/tournaments.md)
const TABLE_OVER_MS = 6000;
// A table host alone at its table for this long stops it; a reload of the others is shorter
const TABLE_ALONE_MS = 10_000;
const SNAPSHOT_RETRY_MS = 2000;

export class NetworkLobby implements Screen {
  private container: HTMLElement;
  private screenManager: ScreenManager;
  private room: RoomConnection;
  private readonly ownsNewRoom: boolean;
  private lobbyState: LobbyState | null = null;
  private myNickname: string;
  private notice: string | null = null;
  private diagnostics = new Map<string, PeerDiagnostics>();
  private diagnosticsTimer: number | null = null;
  private handedOver = false;   // The room now belongs to the game screen
  private qrBig = false;        // The QR code was tapped to make it easier to scan
  private readonly onViewportResize = () => this.keepChatInputInView();

  constructor(container: HTMLElement, screenManager: ScreenManager, options: LobbyOptions) {
    this.container = container;
    this.screenManager = screenManager;
    this.myNickname = localStorage.getItem(NICKNAME_KEY) || generateNickname();

    if ('room' in options) {
      // Coming back from a game: keep using the same room
      this.room = options.room;
      this.ownsNewRoom = false;
    } else {
      const create = options.mode === 'host';
      const code = options.mode === 'host' ? generateRoomCode() : options.roomId;
      this.room = new RoomConnection(code, { create, nickname: this.myNickname, touch: isTouchDevice() });
      this.ownsNewRoom = true;
    }
  }

  render(): void {
    // Layout: screens.css and design/screen-layout.md
    this.container.innerHTML = `
      <div class="ui-screen lobby-container">
        <div class="lobby-header">
          <div class="lobby-head">
            <h1 class="ui-title lobby-title">${t('lobby.title')}</h1>
            ${howToPlayButton()}
          </div>
          <div id="connectionStatus" class="lobby-status"></div>
          <div id="lobbyNotice" class="lobby-notice"></div>
          <div id="relayBox" class="lobby-relay"></div>
        </div>
        <div class="lobby-grid">
          <div id="settingsPanel" class="ui-panel lobby-panel lobby-side"></div>
          <div id="playersPanel" class="ui-panel lobby-panel lobby-players"></div>
          <div id="chatPanel" class="ui-panel lobby-panel lobby-panel-chat"></div>
        </div>
      </div>
    `;
    this.buildSettingsPanel();
    void this.loadRelay();
    bindHowToPlay(this.container);
    this.buildChatPanel();
    // The on-screen keyboard shrinks the visual viewport
    window.visualViewport?.addEventListener('resize', this.onViewportResize);

    this.room.setCallbacks({
      onStatus: () => this.renderStatus(),
      onLobbyUpdate: (state) => {
        this.lobbyState = state;
        this.updateUI();
        this.checkTable();
      },
      onPhase: (phase, { resume }) => {
        if (phase === 'game') this.enterGame(resume);
      },
      onHostPresence: () => this.renderStatus(),
      onNotice: (text) => {
        this.notice = text;
        this.renderStatus();
      },
      onClosed: (reason) => this.screenManager.showMainMenu(reason),
    });

    // Debug / end-to-end test hook
    const room = this.room;
    (window as unknown as { __teratronTournament?: unknown }).__teratronTournament = () => ({
      tournament: room.getTournament(), self: room.getSelfId(), seat: room.getTableSeat(),
    });

    this.lobbyState = this.room.getLobbyState();
    this.updateUI();
    this.diagnosticsTimer = window.setInterval(() => void this.refreshDiagnostics(), DIAGNOSTICS_INTERVAL_MS);

    if (this.ownsNewRoom) {
      void this.room.connect();
    } else if (this.room.getPhase() === 'game') {
      // The game restarted while we were on our way back here
      this.enterGame(true);
    } else {
      this.checkTable();
    }
  }

  // === Rendering ===

  private updateUI(): void {
    this.renderStatus();
    this.renderSettingsPanel();
    this.renderPlayersPanel();
    this.renderChatPanel();
  }

  private renderStatus(): void {
    const statusEl = document.getElementById('connectionStatus');
    const noticeEl = document.getElementById('lobbyNotice');
    if (!statusEl || !noticeEl) return;

    const status: RoomStatus = this.room.getStatus();
    let text: string;
    let color = '#ff0';
    if (status === 'connecting') {
      text = t('lobby.connecting');
    } else if (status === 'searching') {
      text = t('lobby.searching');
    } else if (status === 'closed') {
      text = t('lobby.disconnected');
      color = '#f44';
    } else if (!this.room.isHost() && !this.room.isHostPresent()) {
      text = t('lobby.hostAway');
      color = '#fa0';
    } else if (this.room.isHost() && this.lobbyState && getFilledSlotCount(this.lobbyState) < 2) {
      text = t('lobby.created');
      color = '#0f0';
    } else {
      text = t('lobby.connected');
      color = '#0f0';
    }
    statusEl.textContent = text;
    statusEl.style.color = color;

    const hints: string[] = [];
    if (this.notice) hints.push(this.notice);
    if (status === 'ready' && !this.room.hasTurn()) {
      hints.push(t(this.room.relayDidFail() ? 'lobby.relayNoAnswer' : this.relay === 'locked' ? 'lobby.relayOff' : 'lobby.relayNone'));
    }
    noticeEl.textContent = hints.join(' ');
  }

  // The password-locked relay (design/networking.md, "The relay is off until somebody
  // unlocks it"). Built when its state is known and when it changes, not on every change
  // of the room: it has a text field.
  private relay: RelayState = 'none';

  private async loadRelay(): Promise<void> {
    this.relay = await relayState();
    this.renderRelay();
    this.renderStatus();
  }

  private renderRelay(asking = false, error = ''): void {
    const box = document.getElementById('relayBox');
    if (!box) return;
    if (this.relay === 'none') {
      box.innerHTML = '';
    } else if (this.relay === 'on') {
      box.innerHTML = `<span class="lobby-relay-on">${t('lobby.relayOn')}</span>
        <button id="relayOff" class="ui-btn ui-btn-sm ui-btn-red">${t('lobby.relayTurnOff')}</button>`;
    } else if (!asking) {
      box.innerHTML = `<button id="relayAsk" class="ui-btn ui-btn-sm ui-btn-teal">${t('lobby.relayUse')}</button>`;
    } else {
      box.innerHTML = `
        <form id="relayForm" class="lobby-relay-form">
          <input id="relayPassword" class="ui-input" type="password" placeholder="${t('lobby.relayPassword')}" aria-label="${t('lobby.relayPassword')}"
            autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" />
          <button id="relayOk" class="ui-btn ui-btn-sm ui-btn-green" type="submit">OK</button>
          <button id="relayCancel" class="ui-btn ui-btn-sm ui-btn-red" type="button">✕</button>
        </form>
        <div id="relayError" class="lobby-relay-error">${escapeHtml(error)}</div>`;
    }
    document.getElementById('relayAsk')?.addEventListener('click', () => {
      this.renderRelay(true);
      document.getElementById('relayPassword')?.focus();
    });
    document.getElementById('relayCancel')?.addEventListener('click', () => this.renderRelay());
    document.getElementById('relayOff')?.addEventListener('click', () => {
      disableRelay();
      // The connections of the room were made with the relay: start them again without
      window.location.reload();
    });
    document.getElementById('relayForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const field = document.getElementById('relayPassword') as HTMLInputElement | null;
      const ok = document.getElementById('relayOk') as HTMLButtonElement | null;
      if (!field || !field.value || !ok) return;
      ok.disabled = true;
      ok.textContent = '…';
      void enableRelay(field.value).then((opened) => {
        // The room is joined again with the relay (the tab remembers the room)
        if (opened) window.location.reload();
        else {
          this.renderRelay(true, t(window.isSecureContext ? 'lobby.relayWrong' : 'lobby.relayHttps'));
          document.getElementById('relayPassword')?.focus();
        }
      });
    });
  }

  // The side panel is built once: the nickname field, the room code and the QR code
  // never change, and rebuilding a text field while it is being used would close the
  // on-screen keyboard of a phone. Only the options and the start button are re-rendered.
  private buildSettingsPanel(): void {
    const panel = document.getElementById('settingsPanel');
    if (!panel) return;
    const roomId = this.room.code;
    const link = this.room.getLink();

    panel.innerHTML = `
      <div class="lobby-sec lobby-sec-settings">
        <div id="lobbyOptions"></div>
        <div class="ui-field">
          <label class="ui-label" for="nicknameInput">${t('lobby.nickname')}</label>
          <div class="ui-row">
            <input id="nicknameInput" class="ui-input lobby-nickname" type="text" maxlength="24" value="${escapeHtml(this.myNickname)}"
              autocapitalize="words" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" />
            <button id="randomNicknameBtn" class="ui-btn ui-btn-blue lobby-dice" title="${t('lobby.randomNickname')}">🎲</button>
          </div>
        </div>
      </div>

      <div id="roomSection" class="lobby-sec lobby-sec-room">
        <label class="ui-label">${t('lobby.roomCode')}</label>
        <div class="lobby-room">
          <div class="lobby-room-main">
            <div id="roomCode" class="lobby-code">${escapeHtml(roomId)}</div>
            <div class="ui-row">
              <button id="copyCodeBtn" class="ui-btn ui-btn-blue">${t('lobby.copyCode')}</button>
              <button id="copyLinkBtn" class="ui-btn ui-btn-blue">${t('lobby.copyLink')}</button>
            </div>
          </div>
          <div class="lobby-qr-wrap">
            <button id="qrBtn" class="lobby-qr" title="${t('lobby.scan')}" aria-label="${t('lobby.qrLabel')}">${qrSvg(link)}</button>
            <div id="qrCaption" class="lobby-qr-caption"></div>
          </div>
        </div>
      </div>

      <div id="lobbyAction" class="lobby-sec lobby-sec-action"></div>

      <div class="lobby-sec lobby-sec-leave">
        <button id="disconnectBtn" class="ui-btn ui-btn-red ui-btn-wide">${t('lobby.leave')}</button>
      </div>
    `;

    const nicknameInput = document.getElementById('nicknameInput') as HTMLInputElement;
    nicknameInput.addEventListener('change', () => {
      const nickname = nicknameInput.value.trim();
      if (nickname) this.setNickname(nickname);
    });
    nicknameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') nicknameInput.blur();   // "Done" on a phone keyboard
    });
    document.getElementById('randomNicknameBtn')?.addEventListener('click', () => {
      const nickname = generateNickname();
      this.setNickname(nickname);
      nicknameInput.value = nickname;
    });
    this.setupCopyButton('copyCodeBtn', roomId, t('lobby.copyCode'));
    this.setupCopyButton('copyLinkBtn', link, t('lobby.copyLink'));
    document.getElementById('qrBtn')?.addEventListener('click', () => {
      this.qrBig = !this.qrBig;
      this.renderQrSize();
    });
    this.renderQrSize();
    document.getElementById('disconnectBtn')?.addEventListener('click', () => {
      this.room.leave();
      this.screenManager.showMainMenu();
    });
  }

  private renderQrSize(): void {
    document.getElementById('roomSection')?.classList.toggle('lobby-qr-big', this.qrBig);
    const caption = document.getElementById('qrCaption');
    if (caption) caption.innerHTML = `<span>${t('lobby.scan')} · </span>${t(this.qrBig ? 'lobby.qrShrink' : 'lobby.qrEnlarge')}`;
  }

  private renderSettingsPanel(): void {
    const options = document.getElementById('lobbyOptions');
    const action = document.getElementById('lobbyAction');
    if (!options || !action) return;

    const state = this.lobbyState;
    const isHost = this.room.isHost();
    const editable = isHost && state !== null;
    const gameMode = state?.gameMode ?? 'ffa';
    const levelMode = state?.levelMode ?? 'cycle';
    const canStart = state !== null && canStartGame(state);
    const tournament = state ? this.room.getTournament() : null;
    // The mode stays as it is while a stage of a tournament is played
    const modeEditable = editable && tournament?.status !== 'playing';

    options.innerHTML = `
      <h3 class="ui-heading lobby-heading">${t(isHost ? 'lobby.settings' : 'lobby.info')}</h3>

      <div class="ui-field">
        <label class="ui-label">${t('setup.gameMode')}</label>
        <div class="ui-row lobby-modes">
          <button id="ffaBtn" class="ui-toggle" aria-pressed="${!tournament && gameMode === 'ffa'}" ${modeEditable ? '' : 'disabled'}>${t('setup.ffa')}</button>
          <button id="teamBtn" class="ui-toggle" aria-pressed="${!tournament && gameMode === 'team'}" ${modeEditable ? '' : 'disabled'}>${t('setup.teams')}</button>
          <button id="tournamentBtn" class="ui-toggle" aria-pressed="${!!tournament}" title="${t('tournament.title')}" ${modeEditable ? '' : 'disabled'}>${t('tournament.mode')}</button>
        </div>
      </div>
      ${tournament ? tournamentOptionsHtml(tournament, editable) : ''}

      <div class="ui-field">
        <label class="ui-label">${t('setup.level')}</label>
        ${state ? levelPickerHtml(levelMode, editable) : `<div style="color: #666;">${t('common.loading')}</div>`}
      </div>
    `;

    // On a phone the start button stays in view (screens.css: .ui-sticky)
    action.classList.toggle('ui-sticky', state !== null && isHost);
    if (!state) {
      action.innerHTML = `<div class="ui-banner">${t('lobby.connectingRoom')}</div>`;
    } else if (tournament) {
      action.innerHTML = tournamentActionHtml(tournament, isHost, this.room.canStartStage());
    } else if (isHost) {
      action.innerHTML = `
        <button id="startGameBtn" class="ui-start" ${canStart ? '' : 'disabled'}>
          ${t('setup.start')}
          ${canStart ? '' : `<small>(${t(gameMode === 'team' ? 'lobby.needsThree' : 'lobby.needsTwo')})</small>`}
        </button>`;
    } else {
      action.innerHTML = `<div class="ui-banner">${t('lobby.waitingHost')}</div>`;
    }

    document.getElementById('ffaBtn')?.addEventListener('click', () => { this.room.setTournament(false); this.room.setGameMode('ffa'); });
    document.getElementById('teamBtn')?.addEventListener('click', () => { this.room.setTournament(false); this.room.setGameMode('team'); });
    bindLevelPicker(() => this.lobbyState?.levelMode ?? 'cycle', (mode) => this.room.setLevelMode(mode));
    document.getElementById('startGameBtn')?.addEventListener('click', () => this.room.startGame());
    // The nickname field follows a name typed in the list of participants, and is closed
    // once a tournament has started (design/tournaments.md)
    const nickname = document.getElementById('nicknameInput') as HTMLInputElement | null;
    if (nickname) {
      const locked = namesLocked(tournament);
      nickname.disabled = locked;
      for (const button of nickname.parentElement?.querySelectorAll('button') ?? []) button.disabled = locked;
      if (document.activeElement !== nickname && nickname.value !== this.myNickname) nickname.value = this.myNickname;
    }
    // Tournament (design/tournaments.md)
    document.getElementById('tournamentBtn')?.addEventListener('click', () => {
      this.room.setTournament(true);
      // `?stageSeconds=<n>`: stages of seconds, for tests
      const seconds = Number(new URLSearchParams(window.location.search).get('stageSeconds'));
      if (seconds > 0) this.room.setStageMs(seconds * 1000);
    });
    document.getElementById('stageLength')?.addEventListener('change', (e) => this.room.setStageMs(Number((e.target as HTMLSelectElement).value)));
    document.getElementById('stageStartBtn')?.addEventListener('click', () => {
      track(`tournament/stage/${peopleBucket(this.room.getParticipants().length + (this.room.getTournament()?.bots?.length ?? 0))}`);
      this.room.startStage();
    });
    document.getElementById('stageEndBtn')?.addEventListener('click', () => this.room.endStage());
    document.getElementById('tournamentEndBtn')?.addEventListener('click', () => this.room.endTournament());
  }

  private setNickname(nickname: string): void {
    this.myNickname = nickname;
    localStorage.setItem(NICKNAME_KEY, nickname);
    this.room.setNickname(nickname);
  }

  private setupCopyButton(id: string, text: string, label: string): void {
    document.getElementById(id)?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(text).then(() => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.textContent = t('lobby.copied');
        setTimeout(() => {
          const current = document.getElementById(id);
          if (current) current.textContent = label;
        }, 2000);
      });
    });
  }

  private renderPlayersPanel(): void {
    const panel = document.getElementById('playersPanel');
    if (!panel) return;
    // Not while the name of a local player is being typed: rebuilt when the field is left
    if (document.activeElement?.classList.contains('lobby-guest-name')) return;

    const state = this.lobbyState;
    if (!state) {
      panel.innerHTML = `
        <h3 class="ui-heading">${t('setup.players')}</h3>
        <div class="lobby-empty">${t('lobby.waitingData')}</div>
      `;
      return;
    }

    const tournament = this.room.getTournament();
    if (tournament) {
      panel.innerHTML = tournamentPanelHtml(this.room, tournament, state.hostPeerId, isTouchDevice());
      document.getElementById('sitOutBtn')?.addEventListener('click', () => this.room.leaveSlot());
      document.getElementById('sitInBtn')?.addEventListener('click', () => this.room.stayIn());
      document.getElementById('addExtraBtn')?.addEventListener('click', () => this.room.addLocalPlayer(0));
      const remove = document.getElementById('removeExtraBtn');
      remove?.addEventListener('click', () => this.room.removeLocalPlayer(Number(remove.dataset.guest)));
      // Names, until the first stage starts
      for (const field of panel.querySelectorAll<HTMLInputElement>('.tour-name-input')) {
        field.addEventListener('change', () => {
          if (field.dataset.guest) this.room.renameLocalPlayer(Number(field.dataset.guest), field.value);
          else if (field.value.trim()) this.setNickname(field.value.trim());
        });
        field.addEventListener('blur', () => window.setTimeout(() => this.updateUI(), 0));
        field.addEventListener('keydown', (e) => { if (e.key === 'Enter') field.blur(); });
      }
      // Bots (organiser)
      document.getElementById('addTourBotBtn')?.addEventListener('click', () => this.room.addTournamentBot());
      for (const button of panel.querySelectorAll<HTMLElement>('.tour-bot-remove')) {
        button.addEventListener('click', () => this.room.removeTournamentBot(Number(button.dataset.bot)));
      }
      for (const select of panel.querySelectorAll<HTMLSelectElement>('.tour-bot-level')) {
        select.addEventListener('change', () => this.room.setTournamentBotLevel(Number(select.dataset.bot), select.value as BotDifficulty));
      }
      return;
    }

    const isHost = this.room.isHost();
    const mySlotIndex = this.room.getMySlotIndex();
    const mode = state.gameMode;
    const slot = (i: SlotIndex) => this.renderSlot(i, mode, mySlotIndex, isHost);

    const slotsHtml = mode === 'team'
      ? `<div>
           <h4 class="lobby-team-heading" style="color: ${getSlotColor('team', 0)};">${t('team.purple')}</h4>
           ${slot(0)}${slot(2)}
         </div>
         <hr class="lobby-team-rule" />
         <div>
           <h4 class="lobby-team-heading" style="color: ${getSlotColor('team', 1)};">${t('team.brown')}</h4>
           ${slot(1)}${slot(3)}
         </div>`
      : `${slot(0)}${slot(1)}${slot(2)}${slot(3)}`;

    const selfId = this.room.getSelfId();
    const spectatorsHtml = state.spectators.map(peer => `
      <div class="ui-seat lobby-spectator">
        <div class="ui-seat-name">👁 ${escapeHtml(peer.nickname)}${peer.peerId === selfId ? ` (${t('common.you')})` : ''}${peer.peerId === state.hostPeerId ? ' 🛠️' : ''}${peer.queued ? ` <span title="${t('lobby.askedToPlay')}" class="lobby-wants">· ${t('lobby.wantsToPlay')}</span>` : ''}</div>
        ${this.linkBadge(peer.peerId)}
      </div>
    `).join('');

    panel.innerHTML = `
      <h3 class="ui-heading">${t('setup.players')}</h3>
      ${slotsHtml}
      ${state.spectators.length > 0 ? `
        <h3 id="spectatorsHeading" class="ui-heading lobby-heading-sub">${t('lobby.spectators', { n: state.spectators.length, max: MAX_WATCHERS })}</h3>
        ${spectatorsHtml}
      ` : ''}
    `;

    for (const i of [0, 1, 2, 3] as SlotIndex[]) {
      document.getElementById(`joinSlot${i}`)?.addEventListener('click', () => this.room.joinSlot(i));
      document.getElementById(`leaveSlot${i}`)?.addEventListener('click', () => this.room.leaveSlot());
      // More players on this machine
      document.getElementById(`addLocal${i}`)?.addEventListener('click', () => this.room.addLocalPlayer(i));
      const guestName = document.getElementById(`guestName${i}`) as HTMLInputElement | null;
      const guestId = Number(guestName?.dataset.guest);
      document.getElementById(`removeLocal${i}`)?.addEventListener('click', () => this.room.removeLocalPlayer(guestId));
      guestName?.addEventListener('change', () => this.room.renameLocalPlayer(guestId, guestName.value));
      guestName?.addEventListener('blur', () => window.setTimeout(() => this.renderPlayersPanel(), 0));
      guestName?.addEventListener('keydown', (e) => { if (e.key === 'Enter') guestName.blur(); });
      // Bots (host only)
      document.getElementById(`addBot${i}`)?.addEventListener('click', () => this.room.addBot(i, 'normal'));
      document.getElementById(`removeBot${i}`)?.addEventListener('click', () => this.room.removeBot(i));
      document.getElementById(`botLevel${i}`)?.addEventListener('change', (e) => {
        this.room.setBotDifficulty(i, (e.target as HTMLSelectElement).value as BotDifficulty);
      });
    }
  }

  // Latency and path (direct / relayed) of our connection to a player. The element is
  // there (empty) before anything is known, so that new figures can be written into it
  // without rebuilding the buttons around it.
  private linkBadge(peerId: string | null): string {
    if (!peerId || peerId === this.room.getSelfId()) return '';
    const info = this.diagnostics.get(peerId);
    return `<span class="link-badge${info?.path === 'relay' ? ' link-badge-relay' : ''}" data-peer="${escapeHtml(peerId)}" title="${t('lobby.linkTitle')}">${this.linkText(info)}</span>`;
  }

  private linkText(info: PeerDiagnostics | undefined): string {
    if (!info) return '';
    const rtt = info.rttMs !== null ? `${info.rttMs}ms` : '';
    const path = info.path === 'relay' ? t('lobby.linkRelay') : info.path === 'direct' ? t('lobby.linkDirect') : '';
    return [rtt, path].filter(Boolean).join(' · ');
  }

  private async refreshDiagnostics(): Promise<void> {
    const list = await this.room.getDiagnostics();
    this.diagnostics = new Map(list.map(d => [d.userId, d]));
    // How this room is reached, once (design/usage-stats.md)
    const path = list.find(d => d.path !== 'unknown')?.path;
    if (path) track(`net/path/${path}`);
    if (this.room.relayDidFail()) track('net/relay/failed');
    // In place: a button that is rebuilt while a finger is on it loses the tap
    for (const badge of document.querySelectorAll<HTMLElement>('#playersPanel .link-badge')) {
      const info = this.diagnostics.get(badge.dataset.peer ?? '');
      const text = this.linkText(info);
      if (badge.textContent !== text) badge.textContent = text;
      badge.classList.toggle('link-badge-relay', info?.path === 'relay');
    }
  }

  private renderSlot(index: SlotIndex, mode: GameMode, mySlotIndex: SlotIndex | null, isHost: boolean): string {
    const slot = this.lobbyState!.slots[index];
    const color = getSlotColor(mode, index);
    const isOccupied = slot.peerId !== null;
    const isMe = slot.slotIndex === mySlotIndex;
    // Somebody else on my machine (design/networking.md, "Several players on one machine")
    const isMyGuest = !!slot.guest && slot.peerId === this.room.getSelfId();
    const smallBtn = (id: string, label: string, kind: string) =>
      `<button id="${id}" class="ui-btn ui-btn-sm ui-btn-${kind}">${label}</button>`;

    let statusText: string;
    let actions = '';

    if (slot.ai) {
      statusText = `${escapeHtml(slot.nickname)} 🤖`;
      if (isHost) {
        const options = (['easy', 'normal', 'hard'] as const)
          .map(d => `<option value="${d}" ${slot.ai === d ? 'selected' : ''}>${botLevel(d)}</option>`).join('');
        actions = `<select id="botLevel${index}" class="ui-select lobby-bot-level" aria-label="${t('lobby.botLevel')}">${options}</select>
          ${smallBtn(`removeBot${index}`, '✕', 'red')}`;
      } else {
        statusText += ` <span class="lobby-seat-ai-level">(${botLevel(slot.ai)})</span>`;
      }
    } else if (isMyGuest) {
      statusText = `<input id="guestName${index}" class="ui-input lobby-guest-name" type="text" maxlength="${MAX_NAME_LENGTH}"
        value="${escapeHtml(slot.nickname)}" data-guest="${slot.guest}" aria-label="${t('lobby.guestName')}"
        autocapitalize="words" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" />`;
      actions = `<span class="lobby-seat-with">${t('lobby.withYou')}</span>${smallBtn(`removeLocal${index}`, '✕', 'red')}`;
    } else if (slot.guest) {
      statusText = `${escapeHtml(slot.nickname || t('common.player'))} <span class="lobby-seat-with">${escapeHtml(t('lobby.with', { name: slot.hostName ?? '' }))}</span>`;
      actions = this.linkBadge(slot.peerId);
    } else if (isOccupied) {
      statusText = escapeHtml(slot.nickname || t('common.player'));
      if (isMe) statusText += ` (${t('common.you')})`;
      if (slot.isHost) statusText += ' 🛠️';
      actions = isMe ? smallBtn(`leaveSlot${index}`, t('lobby.leaveSeat'), 'red') : this.linkBadge(slot.peerId);
    } else {
      statusText = t('lobby.open');
      actions = smallBtn(`joinSlot${index}`, t('lobby.joinSeat'), 'blue');
      // More people at this keyboard: only for somebody who plays, and not on touch layouts
      if (mySlotIndex !== null && !isTouchDevice() && this.room.getMySlots().length <= MAX_GUESTS) {
        actions += smallBtn(`addLocal${index}`, t('lobby.addLocal'), 'green');
      }
      if (isHost) actions += smallBtn(`addBot${index}`, t('lobby.addBot'), 'teal');
    }

    return `
      <div class="ui-seat${isMe || isMyGuest ? ' ui-seat-mine' : ''}${isOccupied ? '' : ' lobby-seat-open'}">
        <div class="ui-seat-dot" style="background: ${color}; box-shadow: ${isOccupied ? `0 0 8px ${color}` : 'none'};"></div>
        <div class="ui-seat-name">${statusText}</div>
        ${actions}
      </div>
    `;
  }

  // The chat panel is built once, so that the text field (and with it the on-screen
  // keyboard of a phone) survives the arrival of messages; renderChatPanel fills it in.
  private buildChatPanel(): void {
    const panel = document.getElementById('chatPanel');
    if (!panel) return;

    panel.innerHTML = `
      <h3 class="ui-heading">${t('lobby.chat')}</h3>
      <div id="chatMessages" class="lobby-chat-messages"></div>
      <div class="ui-row">
        <input id="chatInput" class="lobby-chat-input" type="text" maxlength="300" placeholder="${t('lobby.chatPlaceholder')}"
          autocomplete="off" enterkeyhint="send" aria-label="${t('lobby.chatLabel')}" />
        <button id="chatSendBtn" class="ui-btn ui-btn-green lobby-chat-send">${t('lobby.chatSend')}</button>
      </div>
    `;

    const chatInput = document.getElementById('chatInput') as HTMLInputElement;
    const sendChat = () => {
      const text = chatInput.value.trim();
      if (text) {
        chatInput.value = '';
        this.room.sendChat(text);
      }
    };
    document.getElementById('chatSendBtn')?.addEventListener('click', () => {
      sendChat();
      chatInput.focus();   // Keeps the on-screen keyboard open for the next message
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendChat();
    });
    chatInput.addEventListener('focus', () => window.setTimeout(() => this.keepChatInputInView(), 300));
  }

  private renderChatPanel(): void {
    const chatMessages = document.getElementById('chatMessages');
    const chatInput = document.getElementById('chatInput') as HTMLInputElement | null;
    const sendBtn = document.getElementById('chatSendBtn') as HTMLButtonElement | null;
    if (!chatMessages || !chatInput || !sendBtn) return;

    const state = this.lobbyState;
    const mode = state?.gameMode ?? 'ffa';
    const messages = state?.chatMessages ?? [];
    const enabled = state !== null;

    chatMessages.innerHTML = messages.length === 0
      ? `<div class="lobby-chat-empty">${t(enabled ? 'lobby.chatEmpty' : 'lobby.connecting')}</div>`
      : messages.map(msg => {
        // White for non-players (null slot), otherwise the slot colour
        const color = msg.senderSlotIndex !== null ? getSlotColor(mode, msg.senderSlotIndex) : '#fff';
        return `<div><span style="color: ${color};">${escapeHtml(msg.senderNickname)}:</span> ${escapeHtml(msg.text)}</div>`;
      }).join('');
    chatMessages.scrollTop = chatMessages.scrollHeight;
    chatInput.disabled = !enabled;
    sendBtn.disabled = !enabled;
  }

  // Phones: when the on-screen keyboard opens or changes size, keep the chat field in
  // the part of the page that is still visible.
  private keepChatInputInView(): void {
    const chatInput = document.getElementById('chatInput');
    if (!chatInput || document.activeElement !== chatInput) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const rect = chatInput.getBoundingClientRect();
    const overshoot = rect.bottom + 8 - viewport.height - viewport.offsetTop;
    if (overshoot > 0) window.scrollBy(0, overshoot);
    else if (rect.top < viewport.offsetTop) window.scrollBy(0, rect.top - viewport.offsetTop - 8);
  }

  // === Game hand-over ===

  // Open the game screen. `resume`: the game was already running when we arrived
  // (reload, late join), so we need a snapshot of it.
  private enterGame(resume: boolean): void {
    const config = this.room.getGameConfig();
    if (!config || this.handedOver) return;
    this.handedOver = true;

    const room = this.room;
    const screenManager = this.screenManager;
    const base = room.createTransport();
    // `?lag=<ms>` adds artificial latency, to test the netcode on one machine
    const transport = DEBUG_LAG ? new LaggedTransport(base, DEBUG_LAG) : base;

    let session: GameSession;
    if (room.isHost()) {
      // Seats change hands at round starts (design/spectators.md): the room plans the
      // next round, the session applies it and the room follows
      const host = createHostSession(config, transport, { onRosterApplied: (players) => room.setActiveRoster([...players]) });
      room.setActiveRoster(config.players);
      room.setNextPlayersListener((players) => host.setNextPlayers(players));
      room.setSnapshotProvider(() => host.makeSnapshot());
      session = host;
    } else {
      const guest = new GuestSession(transport, room.getMySlots(), config.players, {
        awaitSnapshot: resume, selfId: room.getSelfId() ?? undefined,
      });
      if (resume) {
        void room.requestSnapshot().then(data => (data ? guest.loadSnapshot(data) : guest.skipSnapshot()));
      }
      session = guest;
    }

    // What the game screen shows about the room: how to join, who watches, and the
    // buttons to ask for a seat or give it up
    const roomInfo: GameRoomInfo = {
      code: room.code,
      link: room.getLink(),
      audience: () => room.getAudience(),
      onChange: null,
      askToPlay: () => room.askToPlay(),
      cancelAsk: () => room.cancelAsk(),
      stepDown: () => room.stepDown(),
      stayIn: () => room.stayIn(),
    };

    // From here on the room reports to the game, not to this (discarded) screen
    room.setCallbacks({
      onLobbyUpdate: () => roomInfo.onChange?.(),
      onPhase: (phase) => {
        if (phase === 'lobby') {
          room.setSnapshotProvider(null);
          room.setNextPlayersListener(null);
          screenManager.showNetworkLobby({ room });
        }
      },
      onHostPresence: (present) => {
        if (!present) console.info('[room] host disconnected; waiting for it to return');
      },
      onClosed: (reason) => screenManager.showMainMenu(reason),
    });

    screenManager.showGame(config, session, {
      onBackToLobby: room.isHost() ? () => room.setPhase('lobby') : undefined,
      onLeave: () => room.leave(),
      room: roomInfo,
      stats: { kind: 'network', simulating: room.isHost() },
    });
  }

  // === A table of a tournament (design/tournaments.md) ===

  // This user has a table in the stage being played: go and play it
  private checkTable(): void {
    const seat = this.room.getTableSeat();
    if (seat && !seat.done && !this.handedOver) this.enterTable(seat);
  }

  private enterTable(seat: TableSeat): void {
    const room = this.room;
    const config = room.getTableConfig();
    if (!config || this.handedOver) return;
    this.handedOver = true;
    const screenManager = this.screenManager;
    const base = room.createTransport();
    const transport = DEBUG_LAG ? new LaggedTransport(base, DEBUG_LAG) : base;
    const endsAt = performance.now() + seat.stageMs;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let aloneTimer: ReturnType<typeof setTimeout> | null = null;
    let leaving = false;     // The table has stopped: the room's screen is a few seconds away
    let gone = false;

    // Table host: stop when the time is up, and tell the room every round
    let finish = (): void => {};
    let stop = (): void => {};
    let stopped = false;

    let session: GameSession;
    if (seat.host) {
      const tracker = new PlacementTracker();
      const report: TableReport = { id: seat.id, stage: seat.stage, table: seat.index, rounds: [] };
      const publish = (): void => room.publishReport({ ...report, rounds: [...report.rounds] });
      let between = false;   // Between rounds: stopping now loses nothing
      finish = () => {
        if (report.done) return;
        report.done = true;
        publish();
      };
      const host = createHostSession(config, transport, {
        onRosterApplied: (players) => room.setActiveRoster([...players]),
        observer: (frame) => {
          between = frame.round.phase === 'waiting_ready';
          const round = tracker.feed(frame);
          if (round) {
            if (report.rounds.length < MAX_ROUNDS) report.rounds.push(round);
            if (stopped) report.done = true;
            publish();
          } else if (stopped && between) finish();
        },
      });
      stop = () => {
        if (stopped) return;
        stopped = true;
        host.holdNextRound();
        if (between) finish();
      };
      room.setActiveRoster(config.players);
      room.setNextPlayersListener((players) => host.setNextPlayers(players));
      room.setSnapshotProvider(() => host.makeSnapshot());
      publish();
      timers.push(setTimeout(stop, seat.stageMs));
      session = host;
    } else {
      const mine = config.players.filter(p => p.control.type === 'local').map(p => p.slotIndex);
      const guest = new GuestSession(transport, mine, config.players, { awaitSnapshot: seat.resume, selfId: room.getSelfId() ?? undefined });
      if (seat.resume) {
        // The table host may not be connected to us yet (the room's state came from
        // somebody else): ask again once before giving the picture up
        void room.requestSnapshot()
          .then(data => data ?? new Promise<Uint8Array | null>((resolve) => {
            timers.push(setTimeout(() => void room.requestSnapshot().then(resolve), SNAPSHOT_RETRY_MS));
          }))
          .then(data => (data ? guest.loadSnapshot(data) : guest.skipSnapshot()));
      }
      session = guest;
    }

    const backToRoom = (): void => {
      if (gone) return;
      gone = true;
      for (const timer of timers) clearTimeout(timer);
      room.endTableGame(seat.key);
      room.setCallbacks({});
      screenManager.showNetworkLobby({ room });
    };

    room.setCallbacks({
      onLobbyUpdate: () => {
        const now = room.getTableSeat();
        const same = now !== null && now.key === seat.key && now.index === seat.index;
        // The stage is over, or another has started already: nothing to wait for
        if (!same) {
          // (a table that has stopped keeps its few seconds when it is the stage that ended)
          if (leaving && room.getTournament()?.status !== 'playing') return;
          return backToRoom();
        }
        // Alone at the table for a while (a reload is not that): nothing to play
        if (seat.host) {
          const alone = room.tablePresent(now.table) < 2;
          if (!alone && aloneTimer !== null) {
            clearTimeout(aloneTimer);
            aloneTimer = null;
          } else if (alone && aloneTimer === null && !stopped) {
            aloneTimer = setTimeout(() => {
              const seatNow = room.getTableSeat();
              if (seatNow && room.tablePresent(seatNow.table) < 2) stop();
            }, TABLE_ALONE_MS);
            timers.push(aloneTimer);
          }
        }
        if (leaving || !now.done) return;
        leaving = true;
        // Time to see how the last round ended
        timers.push(setTimeout(backToRoom, TABLE_OVER_MS));
      },
      onClosed: (reason) => {
        for (const timer of timers) clearTimeout(timer);
        screenManager.showMainMenu(reason);
      },
    });

    screenManager.showGame(config, session, {
      onLeave: () => {
        finish();
        for (const timer of timers) clearTimeout(timer);
        room.leave();
      },
      stage: { endsAt, over: () => leaving },
      stats: { kind: 'tournament', simulating: seat.host },
      ...(seat.host && { confirmLeave: t('tournament.confirmLeave') }),
      onEnded: () => {
        finish();
        backToRoom();
      },
    });
  }

  cleanup(): void {
    if (this.diagnosticsTimer !== null) {
      clearInterval(this.diagnosticsTimer);
      this.diagnosticsTimer = null;
    }
    window.visualViewport?.removeEventListener('resize', this.onViewportResize);
    // The room stays open when it has been handed to the game screen; leaving
    // the room happens through the LEAVE button or the game's menu button
    if (!this.handedOver && this.room.getStatus() !== 'closed') {
      this.room.setCallbacks({});
    }
  }
}
