# Teratron Revival

A modern web revival of **Teratron**, a multiplayer Tron-style game originally written for MS-DOS. Built with pure P2P networking for zero server costs.

## 🎮 About

Teratron is a fast-paced multiplayer game where 2-4 players control vehicles that leave colored trails. Avoid colliding with trails while using power-ups and weapons to eliminate opponents. Last player standing wins!

## 🏗️ Architecture

- **Pure P2P Multiplayer**
- **TypeScript** - Type-safe client-side code
- **Canvas 2D** - Pixel-perfect retro graphics

See [design/architecture.md](./design/architecture.md) for complete technical details.

## 🚀 Quick Start

### Prerequisites (macOS)

```bash
# Install system dependencies
brew bundle

# Set up local HTTPS certificates (one-time)
mkcert -install
mkdir -p .certs && cd .certs && mkcert localhost 127.0.0.1 ::1
```

### Development

```bash
npm install          # Install dependencies
npm run dev          # Start development server (https://localhost:3000/tron-revival/)
npm run build        # Type-check and build for production
npm run preview      # Preview production build

npm test             # Unit, bot and netcode tests (headless, ~1 min)
npm run test:e2e     # Every browser suite: menus, local and network games, tournaments (needs Chrome + internet)
npm run sim          # Bot statistics per level (for tuning the AI)

npm run sprites      # Rebuild sprite sheet (after changing sprites-source/)
npm run deploy       # Deploy to GitHub Pages (starts the Deploy workflow)
```

The HTTPS certificates are optional: without `.certs/` the dev server uses plain HTTP
(fine on localhost; phones on the LAN need HTTPS for WebRTC).

### Multiplayer across networks (TURN)

Direct peer-to-peer connections fail for roughly 10–15 % of player pairs (mobile data,
strict firewalls). To cover them the game can use a TURN relay, off until somebody types
its password in the lobby: see [design/networking.md](./design/networking.md)
(`.env.example` for local trials).
The lobby warns when no TURN server is configured.

Debug switches (URL parameters): `?lag=120&jitter=40` adds artificial latency,
`?relay=1` forces all traffic through TURN. Press `Shift+F` in game for the debug overlay (`F` alone is full screen).

## 🌐 Deployment

### Deploy to GitHub Pages

```bash
npm run deploy          # Starts the Deploy workflow for main, as pushed (needs the gh CLI)
```

The **Deploy** workflow (`.github/workflows/deploy.yml`, also under Actions → Deploy → Run
workflow) builds the game and publishes it to GitHub Pages:
`https://<username>.github.io/tron-revival/`

### First-time setup

1. Settings → Pages → Source: **GitHub Actions**.
2. For players behind strict networks, publish a TURN relay locked with a password:
   `npm run relay:lock -- --cloudflare <key id>` writes `public/relay.lock.json` (the
   token of a Cloudflare TURN key, encrypted), and whoever has
   the password switches the relay on in the lobby. See
   [design/networking.md](./design/networking.md) ("The relay is off until somebody
   unlocks it").

`npm run deploy:branch` is the old way: it builds locally and pushes to the `gh-pages`
branch, for a repository whose Pages source is still "Deploy from a branch".

## 📁 Project Structure

```
tron-revival/
├── src/
├── public/
│   └── assets/     # Levels, sounds, sprites
├── design/         # Design documentation
└── old-tron/       # Original game reference
```

## 📚 Documentation

- [CLAUDE.md](./CLAUDE.md) - Development methodology
- [design/architecture.md](./design/architecture.md) - Technical architecture
- [design/networking.md](./design/networking.md) - Multiplayer: connectivity, lobby, netcode
- [design/local-and-ai.md](./design/local-and-ai.md) - Local play, sessions and AI players
- [design/level-hazards.md](./design/level-hazards.md) - Level hazards (automatic doors, shell bursts, dentist's hand)
- [TODO.md](./TODO.md) - Backlog
- [design/old-tron-design.md](./design/old-tron-design.md) - Original game mechanics


## 📊 What the published game counts

The site at sortega.github.io counts visits and a few anonymous events (a game started and
of what kind, how long it lasted, phone or computer, connection failures) with
[GoatCounter](https://www.goatcounter.com): no cookies, and never a room code, a name or
anything typed. Nothing is counted in development, in forks, or with `?stats=0` in the
address. Details: [design/usage-stats.md](design/usage-stats.md).

## 📜 License

ISC

## 🎨 Original Game

Created by Sebastian Ortega in 2001 for MS-DOS using Div2.
