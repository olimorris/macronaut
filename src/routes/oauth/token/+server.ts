import type { RequestHandler } from '@sveltejs/kit';
import { giveTokens } from '#lib/server/oauth/endpoints.ts';

export const POST: RequestHandler = ({ request }) => giveTokens(request);
