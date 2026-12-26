import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '../db/index.ts';
import { visitorAddress } from './address.ts';
import { knownDevice } from './devices.ts';
import { addressLimit, deviceLimit, startGuess, type Limit } from './limits.ts';

/** What the limits need to know about a request. */
export type Visitor = Pick<RequestEvent, 'cookies' | 'getClientAddress'>;

/**
 * Asks to make one guess at an account's password or code. It counts as wrong until `right` is
 * called. Returns how long to wait in milliseconds if there have been too many.
 *
 * `account` is the account's own limit. `kind` turns each limit into the one for what's guessed.
 */
export function startVisitorGuess(
	db: Db,
	visitor: Visitor,
	userId: number | undefined,
	account: Limit,
	kind = (limit: Limit) => limit
): { wait: number } | { right(): void } {
	const deviceId = userId && knownDevice(db, visitor.cookies, userId);

	// A device that has signed in to this account before has a limit to itself. So someone guessing
	// from elsewhere can't keep the account's owner out.
	const own = userId && deviceId ? kind(deviceLimit(deviceId, userId)) : account;
	const shared = deviceId ? undefined : kind(addressLimit(visitorAddress(visitor)));

	const guess = startGuess(db, shared ? [own, shared] : [own]);
	if ('wait' in guess) return guess;

	return {
		right() {
			guess.clear(own);
			// Other guesses from this address still count. Otherwise signing in to your own account would
			// be a way to keep guessing at other people's.
			if (shared) guess.takeBack(shared);
		}
	};
}
