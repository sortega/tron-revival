# Items on the field, and portals

Which items appear, how many and where; and the two mouths of the portal. Both follow the
2003 build of the original ([old-tron-2003.md](./old-tron-2003.md), `LanzaItem`, `Item`,
`Boca`) since 17 December 2026. What each item does is in
[old-tron-design.md](./old-tron-design.md), [projectiles.md](./projectiles.md) and
[bodyguards.md](./bodyguards.md). Code: `src/game/ItemLauncher.ts`, `spawnPortals` in
`TronGameState`.

## Items

- A round starts with **6 items plus one per player**. The next one appears after 100–400
  ticks and then one every 200–800, for as long as the round lasts, with no limit.
- Each is **automatic or a weapon, half and half**.
- **Automatic**: 24 times in 100 it is *Swap*; otherwise any of the eight with the same
  chance. So Swap is a third of them (33.5 %) and each of the others 9.5 %.
- **Weapon**, by weight:

  | Glock | Rifle | Uzi | H-bomb | Lock borders | Shotgun | Turbo | Slow |
  |---|---|---|---|---|---|---|---|
  | 21 | 15 | 20 | 20 | 10 | 15 | 10 | 10 |

  of 121.
- **One item in 7 is a mystery**: drawn as the triangle with the question mark, whatever
  it is, and working as what it is.
- Place: anywhere at least 20 px from the edges. Not in the original: an item does not
  appear within 80 px of a player (50 tries, then it is skipped).

## Portals

- Every round has one portal with two mouths. Each mouth is placed at random at least
  20 px from the edges and **not within 40 px, on both axes, of any of the four starting
  corners** (50 or 700, 50 or 550) — all four, however many play. (The original lets a
  mouth be 10 px from an edge; here the whole way out stays inside the arena.) Not in the
  original: the two mouths are at least 100 px apart.
- Whoever touches a mouth (14 px from its centre) comes out **16 px** from the centre of
  the other, in the direction it was travelling: players, bullets, tracers and H-bombs.
- **Satellites** too, 23 px out, along the way they were moving.

## Validation

`tests/items-and-portals.test.ts`: the number of items at the start with 2, 3 and 4
players; over many draws the shares of automatic items, of Swap, of each weapon and of
mysteries; the first later item comes within 100–400 ticks; over many rounds no mouth is
near a starting corner or an edge; a player comes out 16 px from the other mouth.
