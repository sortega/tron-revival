// Hands out short-lived TURN credentials to the game (design/networking.md, "TURN
// configuration"). The long-lived secret, the TURN key's API token, lives only here: the
// browser gets credentials that expire, never the token.
//
// A pure function of (request, env, fetch), so that it can be tested without Cloudflare.

export interface Env {
  /** Id of the Cloudflare Realtime TURN key (not a secret). */
  TURN_KEY_ID: string;
  /** API token of that key: a Worker secret (`wrangler secret put TURN_KEY_API_TOKEN`). */
  TURN_KEY_API_TOKEN: string;
  /** Origins that may ask, separated by commas. */
  ALLOWED_ORIGINS: string;
}

/** How long the credentials work, in seconds: a long evening of play. */
export const TTL_SECONDS = 4 * 60 * 60;

const UPSTREAM = 'https://rtc.live.cloudflare.com/v1/turn/keys';

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export function allowedOrigin(origin: string | null, env: Pick<Env, 'ALLOWED_ORIGINS'>): string | null {
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

export async function handle(request: Request, env: Env, fetchFn: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== '/ice') return new Response('Not found', { status: 404 });

  // Only the game's own pages. (A browser cannot fake this header; a script can, which
  // is why the credentials are short-lived and the key can be rotated.)
  const origin = allowedOrigin(request.headers.get('Origin'), env);
  if (!origin) return new Response('Forbidden', { status: 403 });
  const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
  }
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });

  let iceServers: IceServer[];
  try {
    const upstream = await fetchFn(`${UPSTREAM}/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_SECONDS }),
    });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const json = await upstream.json() as { iceServers?: IceServer | IceServer[] };
    iceServers = Array.isArray(json.iceServers) ? json.iceServers : json.iceServers ? [json.iceServers] : [];
  } catch {
    // The game carries on without a relay; nothing about the failure is passed on
    return new Response(JSON.stringify({ error: 'TURN credentials unavailable' }), {
      status: 502, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // Browsers block port 53: such a URL only times out
  const usable = iceServers
    .map(server => ({ ...server, urls: (Array.isArray(server.urls) ? server.urls : [server.urls]).filter(u => !/:53(\?|$)/.test(u)) }))
    .filter(server => server.urls.length > 0);

  return new Response(JSON.stringify({ iceServers: usable }), {
    status: 200, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
