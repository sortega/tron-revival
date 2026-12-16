// What the lobby shows when the room is a tournament. See design/tournaments.md.

import { t } from '../i18n';
import { escapeHtml } from '../util/html';
import type { RoomConnection } from '../network/RoomConnection';
import { MAX_TOURNAMENT_USERS, standingsOf, userOf } from '../tournament/tournamentLogic';
import type { Tournament } from '../tournament/tournamentLogic';

const STAGE_MINUTES = [1, 2, 3, 5, 7, 10, 15, 20, 30];

const stageLabel = (ms: number): string =>
  (ms % 60_000 === 0 ? t('tournament.minutes', { n: ms / 60_000 }) : t('tournament.seconds', { n: Math.round(ms / 1000) }));

/** The organiser's switch, and the length of a stage */
export function tournamentOptionsHtml(tournament: Tournament | null, editable: boolean): string {
  const on = tournament !== null;
  const idle = !tournament || tournament.status !== 'playing';
  const lengths = tournament && !STAGE_MINUTES.includes(tournament.stageMs / 60_000)
    ? [tournament.stageMs, ...STAGE_MINUTES.map(m => m * 60_000)] : STAGE_MINUTES.map(m => m * 60_000);
  return `
    <div class="ui-field">
      <label class="ui-label" title="${t('tournament.title')}">${t('tournament.label')}</label>
      <div class="ui-row">
        <button id="tournamentOffBtn" class="ui-toggle" aria-pressed="${!on}" ${editable && idle ? '' : 'disabled'}>${t('tournament.off')}</button>
        <button id="tournamentOnBtn" class="ui-toggle" aria-pressed="${on}" ${editable && idle ? '' : 'disabled'}>${t('tournament.on')}</button>
      </div>
    </div>
    ${tournament ? `
    <div class="ui-field">
      <label class="ui-label" for="stageLength">${t('tournament.stageLength')}</label>
      <select id="stageLength" class="ui-select" ${editable && idle ? '' : 'disabled'}>
        ${lengths.map(ms => `<option value="${ms}" ${ms === tournament.stageMs ? 'selected' : ''}>${stageLabel(ms)}</option>`).join('')}
      </select>
    </div>` : ''}`;
}

/** What the big button of the lobby is, by the state of the tournament */
export function tournamentActionHtml(tournament: Tournament, organiser: boolean, players: number): string {
  if (!organiser) {
    return `<div class="ui-banner">${tournament.status === 'playing'
      ? t('tournament.playingStage', { n: tournament.stage }) : t('tournament.waitingOrganiser')}</div>`;
  }
  const enough = players >= 2;
  const needs = enough ? '' : `<small>(${t('tournament.needsTwo')})</small>`;
  switch (tournament.status) {
    case 'setup':
      return `<button id="stageStartBtn" class="ui-start" ${enough ? '' : 'disabled'}>${t('tournament.start')} ${needs}</button>`;
    case 'playing':
      return `<div class="ui-banner">${t('tournament.playingStage', { n: tournament.stage })}</div>
        <button id="stageEndBtn" class="ui-btn ui-btn-red ui-btn-wide" style="margin-top: 0.5rem;">${t('tournament.endStage')}</button>`;
    case 'standings':
      return `<button id="stageStartBtn" class="ui-start" ${enough ? '' : 'disabled'}>${t('tournament.nextStage')} ${needs}</button>
        <button id="tournamentEndBtn" class="ui-btn ui-btn-red ui-btn-wide" style="margin-top: 0.5rem;">${t('tournament.end')}</button>`;
    case 'ended':
      return `<button id="stageStartBtn" class="ui-start" ${enough ? '' : 'disabled'}>${t('tournament.new')} ${needs}</button>`;
  }
}

function standingsHtml(tournament: Tournament, here: ReadonlySet<string>, selfId: string | null): string {
  const rows = standingsOf(tournament);
  if (rows.length === 0) return '';
  const title = tournament.status === 'ended' ? t('tournament.final')
    : tournament.status === 'standings' ? t('tournament.standingsAfter', { n: tournament.stage }) : t('tournament.standings');
  return `
    <h3 class="ui-heading lobby-heading-sub" id="standingsTitle">${title}</h3>
    <table class="tour-table" id="standingsTable">
      <thead><tr><th></th><th class="tour-name">${t('tournament.col.name')}</th><th>${t('tournament.col.rating')}</th>
        <th>${t('tournament.col.rounds')}</th><th>${t('tournament.col.wins')}</th><th>${t('tournament.col.mr')}</th></tr></thead>
      <tbody>
        ${rows.map(row => `<tr class="${here.has(row.pid) ? '' : 'tour-gone'}${userOf(row.pid) === selfId ? ' tour-mine' : ''}" data-pid="${escapeHtml(row.pid)}">
          <td>${row.place}</td><td class="tour-name">${escapeHtml(row.name)}</td><td class="tour-rating">${row.rating}</td>
          <td>${row.rounds}</td><td>${row.wins}</td><td>${row.mr}</td></tr>`).join('')}
      </tbody>
    </table>`;
}

function tablesHtml(tournament: Tournament, selfId: string | null): string {
  if (tournament.status !== 'playing') return '';
  return `
    <h3 class="ui-heading">${t('tournament.tables', { n: tournament.stage })}</h3>
    ${tournament.tables.map((table, i) => `
      <div class="ui-seat tour-row${table.seats.some(pid => userOf(pid) === selfId) ? ' ui-seat-mine' : ''}" data-table="${i}">
        <div class="ui-seat-name"><b>${t('tournament.table', { n: i + 1 })}</b> ·
          ${table.seats.map(pid => escapeHtml(tournament.players[pid]?.name ?? '?') + (userOf(pid) === table.hostId && !pid.includes('#') ? ' 🖥' : '')).join(', ')}</div>
        <span class="tour-note">${t(table.rounds.length === 1 ? 'tournament.rounds.one' : 'tournament.rounds.many', { n: table.rounds.length })}${table.done ? ` · ${t('tournament.tableDone')}` : ''}</span>
      </div>`).join('')}`;
}

/** The players panel of a tournament: who is in, the tables being played, the standings */
export function tournamentPanelHtml(room: RoomConnection, tournament: Tournament, hostId: string | null, touch: boolean): string {
  const selfId = room.getSelfId();
  const people = room.getParticipants();
  const here = new Set(people.map(p => p.pid));
  const sittingOut = room.isSittingOut();
  const myExtra = people.find(p => selfId !== null && p.pid.startsWith(`${selfId}#`));
  const idle = tournament.status !== 'playing';

  const participantsHtml = `
    <h3 class="ui-heading${tournament.stage > 0 ? ' tour-gap' : ''}">${t('tournament.participants', { n: people.length, max: MAX_TOURNAMENT_USERS })}</h3>
    ${people.map((p) => {
      const mine = selfId !== null && userOf(p.pid) === selfId;
      const extra = p.pid.includes('#');
      return `<div class="ui-seat tour-row${mine ? ' ui-seat-mine' : ''}" data-pid="${escapeHtml(p.pid)}">
        <div class="ui-seat-name">${escapeHtml(p.name)}${mine && !extra ? ` (${t('common.you')})` : ''}${p.pid === hostId ? ` 🛠️ <span class="tour-note">${t('tournament.organiser')}</span>` : ''}</div>
        ${mine && !extra && idle ? `<button id="sitOutBtn" class="ui-btn ui-btn-small">${t('tournament.sitOut')}</button>` : ''}
        ${mine && extra && idle ? `<button id="removeExtraBtn" class="ui-btn ui-btn-small" data-guest="${escapeHtml(p.pid.split('#')[1] ?? '')}">${t('tournament.removePlayer')}</button>` : ''}
      </div>`;
    }).join('')}
    ${sittingOut ? `<div class="ui-seat tour-row ui-seat-mine">
        <div class="ui-seat-name">👁 ${t('tournament.sittingOut')} (${t('common.you')})</div>
        ${idle ? `<button id="sitInBtn" class="ui-btn ui-btn-small ui-btn-green">${t('tournament.play')}</button>` : ''}
      </div>` : ''}
    ${!sittingOut && !myExtra && idle && !touch ? `<button id="addExtraBtn" class="ui-btn ui-btn-small" style="margin-top: 0.5rem;">${t('tournament.addPlayer')}</button>` : ''}`;

  return idle
    ? `${standingsHtml(tournament, here, selfId)}${participantsHtml}`
    : `${tablesHtml(tournament, selfId)}${standingsHtml(tournament, here, selfId)}${participantsHtml}`;
}
