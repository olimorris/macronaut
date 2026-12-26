import type { RequestHandler } from '@sveltejs/kit';
import { describeMcp } from '#lib/server/oauth/endpoints.ts';

export const GET: RequestHandler = () => describeMcp();
