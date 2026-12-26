import { isIPv6 } from 'node:net';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The visitor's address, for counting wrong guesses. Nothing else in the auth code reads it.
 *
 * It never reads a forwarded header, because anyone can send one. Behind a proxy, adapter-node's
 * `ADDRESS_HEADER` setting says which header to trust, and `getClientAddress` follows it.
 */
export function visitorAddress(event: Pick<RequestEvent, 'getClientAddress'>): string {
	let address: string;
	try {
		address = event.getClientAddress();
	} catch (error) {
		// It throws when `ADDRESS_HEADER` is set and a request doesn't have that header. Those
		// requests share one limit, so leaving the header out isn't a way round it.
		console.error("Couldn't find a visitor's address:", error);
		return 'unknown';
	}

	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
	if (mapped) return mapped[1];
	return isIPv6(address) ? network(address) : address;
}

/** The first half of an IPv6 address. One visitor usually has all the addresses that share it. */
function network(address: string): string {
	const [start, end] = address.split('%')[0].split('::');
	const groups = start ? start.split(':') : [];
	if (end !== undefined) {
		const after = end ? end.split(':') : [];
		// A dotted IPv4 ending takes the room of two groups.
		const taken = groups.length + after.length + (end.includes('.') ? 1 : 0);
		groups.push(...Array<string>(8 - taken).fill('0'), ...after);
	}
	const half = groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16));
	return `${half.join(':')}::/64`;
}
