# Team Mode

Two teams: **Purple** (slots 0 and 2) and **Brown** (slots 1 and 3), as the
original's *Violetas* and *Marrones*. Team-mates share a trail colour. The mode is called
**Teams** (`EQUIPOS` in Spanish; it was "2 vs 2" there until 2026-12-13).

## How many players

A team game needs **at least three** players (it needed all four until 2026-12-13): with
three, one team has two members and the other plays alone, in whichever seats were taken —
any three seats leave somebody in each team. Nothing else changes for the short-handed
team: same rules, same scoring, so the pair can earn 2 a round and the lone player 1.
The minimum is `minPlayers(gameMode)` in `src/types/lobby.ts`, used by the local set-up,
the lobby and the between-rounds bot fill ([spectators.md](./spectators.md)): a network
team game that falls to two gets a bot in the first free seat, which never leaves a
team empty.

## Rounds and score

- A round ends when one team has nobody left (or both, a draw).
- **Every player still standing at that moment scores one win.** A team that finishes the
  round with both members alive therefore earns 2, with one member alive 1. Members who
  died during the round score nothing, even if their team won. A draw scores nothing.
- **The team score is the sum of its members' wins**, and it is the score that matters.
  This is the original's rule (`ptos[i]++` for every survivor; *Violetas* =
  `ptos[0]+ptos[2]`, *Marrones* = `ptos[1]+ptos[3]`).
- Individual wins and ridiculous deaths (`MR`; `DD`, dumb deaths, in English) are still counted and shown per player.

No extra state is needed: `TronMatchState.scores` holds the individual wins and the team
score is derived from it wherever it is shown.

## Display

- **Between rounds** the team scores are the headline — `PURPLE 5 : 3 BROWN`, each in its
  team colour, with the trophy next to the team that won the round. Below it the usual
  table (wins, MR, name, how they died, ready) lists the players grouped by team, the
  leading team first.
- **Cup or skull** in front of each name follows the same rule as the score: the cup 🏆 is
  for the players **still standing** in the team that won the round — the ones who score.
  A member of the winning team who died gets the skull 💀 like everybody else who died
  (and how they died under the name). In free-for-all nothing changes: the survivor has
  the cup. Before the first round there is neither.
- **Side panel**: in team mode the panel behind the four player slots uses the team
  colours (purple, brown, purple, brown — `sidebar_team` in the sprite atlas) instead of
  the free-for-all red/green/blue/yellow. The image is derived from the free-for-all one
  with `scripts/make-team-sidebar.mjs`, keeping its textures. Dead and empty slots are
  grey as in free-for-all: the **grey panel** is the same texture with every pixel at 30 %
  of its strongest colour, so the four slots are the same dark grey (a plain black-and-white
  version made the blue slot nearly black and the yellow one nearly white). An empty slot
  is the grey panel; a dead player's goes 70 % of the way to it, so that some of its
  colour stays (2026-12-16). A bot's head goes grey by as much.

## Other team rules

- Friendly fire is on: trails, shots and blasts hurt team-mates like anyone else.
- The *Slow* weapon, which slows the other players while its trigger is held, does not
  slow team-mates. (No weapon speeds other players up; Turbo only affects its user.)
- Satellites do not go for team-mates, but kill one who gets in their way ([bodyguards.md](./bodyguards.md)).
- Bots do not hunt team-mates ([local-and-ai.md](./local-and-ai.md)).

## Validation

`tests/rules.test.ts`: a team that wins with both members alive scores 2, with one alive 1
(and only the survivor gets the win, and the cup); a draw scores nothing. The Slow weapon slows the other
team and not a team-mate. `tests/session.test.ts` and `tests/room.test.ts`: three players can
start a team game, two cannot; a team game that falls to two is filled up to three.
