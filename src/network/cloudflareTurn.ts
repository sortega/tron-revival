// Short-lived TURN credentials from Cloudflare Realtime, asked for by the browser itself
// with the key's token (which reaches it only through the password-locked file).
// No DOM. See design/networking.md, "The relay is off until somebody unlocks it".

export interface CloudflareTurnKey {
  keyId: string;
  token: string;
}

/** How long the credentials work, in seconds. A connection is dropped when they expire. */
export const CLOUDFLARE_TTL_SECONDS = 86_400;

const ENDPOINT = 'https://rtc.live.cloudflare.com/v1/turn/keys';

/** The key in an unlocked file, if that is what the file holds. */
export function cloudflareKeyOf(value: unknown): CloudflareTurnKey | null {
  const key = (value as { cloudflare?: Partial<CloudflareTurnKey> } | null)?.cloudflare;
  if (!key || typeof key.keyId !== 'string' || typeof key.token !== 'string') return null;
  if (!/^[0-9a-f]{16,64}$/i.test(key.keyId) || key.token.length === 0) return null;
  return { keyId: key.keyId, token: key.token };
}

/**
 * Ask Cloudflare for ICE servers good for `ttl` seconds. Returns what it answers (an
 * object with `iceServers`), without the addresses on port 53, which browsers block.
 * Throws when Cloudflare refuses or cannot be reached.
 */
export async function mintCloudflareIce(
  key: CloudflareTurnKey, fetchFn: typeof fetch = fetch, ttl = CLOUDFLARE_TTL_SECONDS, signal?: AbortSignal,
): Promise<{ iceServers: { urls: string[]; username?: string; credential?: string }[] }> {
  const response = await fetchFn(`${ENDPOINT}/${key.keyId}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl }),
    ...(signal && { signal }),
  });
  if (!response.ok) throw new Error(`Cloudflare TURN: HTTP ${response.status}`);
  const json = await response.json() as { iceServers?: unknown };
  const list = Array.isArray(json.iceServers) ? json.iceServers : json.iceServers ? [json.iceServers] : [];
  const iceServers = (list as { urls?: unknown; username?: unknown; credential?: unknown }[])
    .map(server => ({
      urls: [server.urls].flat().filter((u): u is string => typeof u === 'string' && !/:53(\?|$)/.test(u)),
      ...(typeof server.username === 'string' && { username: server.username }),
      ...(typeof server.credential === 'string' && { credential: server.credential }),
    }))
    .filter(server => server.urls.length > 0);
  return { iceServers };
}
