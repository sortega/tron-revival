// Cloudflare Worker entry point. See handler.ts.

import { handle } from './handler';
import type { Env } from './handler';

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
};
