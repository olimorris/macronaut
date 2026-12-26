import type { Cookies, RequestEvent } from '@sveltejs/kit';
import type { Db } from '../db/index.ts';
import { findUser, loginKey, type User } from './accounts.ts';
import { visitorAddress } from './address.ts';
import { knownDevice, rememberDevice } from './devices.ts';
import { accountLimit, addressLimit, deviceLimit, startGuess } from './limits.ts';
import { verifyPassword } from './passwords.ts';
import { startSession } from './sessions.ts';

/**
 * Checks an email or username with a password. It doesn't sign the person in: `finishSignIn` does.
 * `wait` is how many milliseconds until the next guess. `wrong` covers an account that doesn't exist.
 */
export async function checkPassword(
	db: Db,
	event: Pick<RequestEvent, 'cookies' | 'getClientAddress'>,
	login: string,
	password: string
): Promise<{ user: User } | { wrong: true } | { wait: number }> {
	const user = findUser(db, login);
	const deviceId = user && knownDevice(db, event.cookies, user.id);

	// A device that has signed in to this account before has a limit to itself. So someone guessing
	// from elsewhere can't keep the account's owner out.
	const own = deviceId ? deviceLimit(deviceId, user.id) : accountLimit(loginKey(login));
	const shared = deviceId ? undefined : addressLimit(visitorAddress(event));

	const guess = startGuess(db, shared ? [own, shared] : [own]);
	if ('wait' in guess) return guess;

	if (!(await verifyPassword(password, user?.passwordHash)) || !user) return { wrong: true };

	// The password may have been reset while it was being checked.
	if (findUser(db, login)?.passwordHash !== user.passwordHash) return { wrong: true };

	guess.clear(own);
	// Other guesses from this address still count. Otherwise signing in to your own account would be
	// a way to keep guessing at other people's.
	if (shared) guess.takeBack(shared);
	return { user };
}

/** Signs someone in once their password, setup code or invite has been accepted. */
export function finishSignIn(db: Db, cookies: Cookies, user: User) {
	// === SECOND STEP (2FA) GOES HERE ===
	// Nothing is signed in yet. To ask for a code, return from here before the lines below, and run
	// them once the code is right.

	rememberDevice(db, cookies, user.id);
	startSession(db, cookies, user.id);
}
