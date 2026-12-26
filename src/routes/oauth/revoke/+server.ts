import type { RequestHandler } from '@sveltejs/kit';
import { revokeToken } from '#lib/server/oauth/endpoints.ts';

export const POST: RequestHandler = ({ request }) => revokeToken(request);
