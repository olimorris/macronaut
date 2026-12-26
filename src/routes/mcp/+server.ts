import type { RequestHandler } from '@sveltejs/kit';
import { answerMcp } from '#lib/server/mcp/server.ts';

export const fallback: RequestHandler = ({ request }) => answerMcp(request);
