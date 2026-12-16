// A rating like TrueSkill: the Weng–Lin model with the Plackett–Luce likelihood (the
// one of OpenSkill), for one player per side and with ties. See design/tournaments.md.

export interface Rating { mu: number; sigma: number }

export const INITIAL_MU = 25;
export const INITIAL_SIGMA = INITIAL_MU / 3;
const BETA = INITIAL_SIGMA / 2;
const KAPPA = 0.0001;            // Sigma never falls to nothing

export const initialRating = (): Rating => ({ mu: INITIAL_MU, sigma: INITIAL_SIGMA });

/** What the standings are sorted by: a level one can be fairly sure of */
export function ordinal(rating: Rating): number {
  return rating.mu - 3 * rating.sigma;
}

/**
 * The ratings after a match. `groups` lists the players from the best place to the
 * worst; players in the same group tied. Returns the new ratings in the same shape.
 */
export function rate(groups: readonly (readonly Rating[])[]): Rating[][] {
  const players: { rating: Rating; rank: number }[] = [];
  groups.forEach((group, rank) => group.forEach(rating => players.push({ rating, rank })));
  if (players.length < 2 || groups.length < 2) return groups.map(group => group.map(r => ({ ...r })));

  const c = Math.sqrt(players.reduce((sum, p) => sum + p.rating.sigma ** 2 + BETA ** 2, 0));
  const strength = players.map(p => Math.exp(p.rating.mu / c));
  // For each player: the strength of those placed no better, and how many share the place
  const below = players.map(p => players.reduce((sum, q, j) => (q.rank >= p.rank ? sum + strength[j]! : sum), 0));
  const tied = players.map(p => players.filter(q => q.rank === p.rank).length);

  const updated = players.map((p, i) => {
    let omega = 0;
    let delta = 0;
    players.forEach((q, j) => {
      if (q.rank > p.rank) return;
      const share = strength[i]! / below[j]!;
      omega += ((i === j ? 1 : 0) - share) / tied[j]!;
      delta += (share * (1 - share)) / tied[j]!;
    });
    const variance = p.rating.sigma ** 2;
    const gamma = p.rating.sigma / c;
    return {
      mu: p.rating.mu + (variance / c) * omega,
      sigma: p.rating.sigma * Math.sqrt(Math.max(1 - (variance / c ** 2) * gamma * delta, KAPPA)),
    };
  });

  let next = 0;
  return groups.map(group => group.map(() => updated[next++]!));
}
