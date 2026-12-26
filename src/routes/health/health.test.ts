import { expect, test } from 'vitest';
import { GET } from './+server';

test('GET /health returns 200 when the visitor’s address can’t be found', async () => {
	// What adapter-node does when `ADDRESS_HEADER` is set and the request has no such header.
	const event = {
		getClientAddress: () => {
			throw new Error('Address header was specified but is absent from request');
		}
	} as unknown as Parameters<typeof GET>[0];

	const response = await GET(event);

	expect(response.status).toBe(200);
});
