import type { RequestHandler } from '@sveltejs/kit';
import { describeOAuth } from '#lib/server/oauth/endpoints.ts';

export const GET: RequestHandler = () => describeOAuth();
