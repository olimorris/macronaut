import type { RequestHandler } from './$types';

/**
 * Says the server is answering requests, for the container's health check. It doesn't query the
 * database, and mustn't ask for the visitor's address: that throws when `ADDRESS_HEADER` is set and
 * the request doesn't carry the header.
 */
export const GET: RequestHandler = () =>
	new Response('ok', { headers: { 'cache-control': 'no-store' } });
