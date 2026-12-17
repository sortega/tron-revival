# Teratron Revival - Development Guide

Instructions for coding agents (and people) working on this repository.

## Project Overview

This project is a modern rewrite of **Teratron**, a multiplayer Tron-style game originally
written in Div2 for MS-DOS. It brings the classic gameplay to the web — retro look,
faithful mechanics — with local play, bots, network play over WebRTC and tournaments.

## Development Methodology

This project follows a **spec-driven development** approach:

1. **Design first** - Every feature and change is written in `design/` before it is coded
2. **Plan** - Make an implementation plan
3. **Execute** - Implement it
4. **Review** - Check that the implementation matches the spec, with tests

### Rules

- **Never code before documenting** - If a feature isn't in `design/`, it doesn't get built
- **Update specs as you learn** - What implementation reveals flows back into the design docs
- **Keep specs current** - Design docs are living documents: they say what the code does
  now, and note when and why a decision changed

## Repository Structure

- **`design/`** - The specifications. Start at [`design/architecture.md`](design/architecture.md):
  it has the list of every design document, the layers of the code and the technology
  choices. `design/old-tron-design.md` describes the original game (the reference for what
  to recreate) and `design/research/` holds ideas and measurements that are not yet specs.
- **`src/`** - The game, in TypeScript:
  - `game/` - the simulation (`TronGameState`), the renderer, input, bots (`ai/`), and the
    sessions that run a game (`session/`: host, guest, the simulation worker)
  - `network/` - rooms over WebRTC (`RoomConnection`), the lobby's rules, the wire format
  - `tournament/` - rating, draws and the state of a tournament (pure functions)
  - `screens/` - menu, local set-up, lobby, how to play
  - `locales/` - every text shown, in `en.ts` and `es.ts`, used through `t()` of `i18n.ts`
  - `util/`, `types/`, `sprites/`
- **`tests/`** - Unit tests (`*.test.ts`, vitest, no browser) and browser suites
  (`e2e/*.e2e.mjs`, headless Chrome)
- **`scripts/`** - Asset builders (`sprites-source/` is packed into the atlas by
  `npm run sprites`), the relay lock, benchmarks
- **`old-tron/`** - The original Div2 source and assets: reference only, never executed
  code. `TRON.PRG` is the source as of 2001; the game as last built (2003) only exists
  compiled, and `TRON-2003.decompiled.prg` is its source recovered by
  `npm run decompile` (`scripts/div2/`, `design/old-tron-2003.md`) — generated, not edited.
  `npm run original` plays it in DOSBox Staging for comparison
  (`npm run original -- SETUP.EXE` for its sound set-up).
- **`TODO.md`** - The backlog.

## Commands

```
npm run dev          # Development server
npm test             # Unit tests
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm run test:e2e     # Every browser suite (needs Chrome and internet); each also runs
                     # alone: npm run test:e2e:menu, :network, :tournament, ...
npm run build        # Production build
```

## Working on This Project

- **Start with design** - Document the change in `design/` first, then code it
- **Validate without a person** - Rules and netcode in unit tests (the simulation runs
  headless); screens and network play in the browser suites
- **Texts** - No user-visible text in the code: add a key to both `src/locales/en.ts` and
  `es.ts`. Spanish follows the words of the original game (`design/i18n.md`)
- **Commits** - One per change, on `main`, with a message that says what changed for the
  player
- **Publishing** - Only when the owner asks: push `main`, then `npm run deploy:branch`
  (or `npm run deploy` once GitHub Pages reads from GitHub Actions)
- **Secrets** - The TURN relay's token is never in the repository, the bundle or a
  `VITE_*` variable; it is handled only by the owner (`design/networking.md`)
- **Keep it iterative** - It's fine to revise a design as you learn

## Key Decisions

- **Language**: TypeScript
- **Style**: Retro graphics, faithful gameplay, modern UX where appropriate
- **Multiplayer**: Built in from the start: private rooms with shareable links, peer to
  peer, no game server
- **Performance**: Must run smoothly in typical modern browsers, phones included
