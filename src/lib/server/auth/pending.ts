import type { Cookies } from '@sveltejs/kit';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { pendingSignIns, users } from '../db/schema.ts';
import type { User } from './accounts.ts';
import { deleteCookie, readCookie, setCookie } from './cookies.ts';
import { newToken, sha256 } from './tokens.ts';

/** How long someone has to enter a code after their password. The cookie lasts as long. */
const MAX_AGE = 10 * 60 * 1000;

/** Remembers that this device gave the right password. It isn't signed in. */
export function startPendingSignIn(db: Db, cookies: Cookies, userId: number) {
	endPendingSignIn(db, cookies);
	db.delete(pendingSignIns).where(lte(pendingSignIns.createdAt, oldest())).run();

	const token = newToken();
	db.insert(pendingSignIns)
		.values({ tokenHash: sha256(token), userId })
		.run();
	setCookie(cookies, 'pending-sign-in', token);
}

/** Whose password this device has given, if it still has to give a code. */
export function pendingUser(db: Db, cookies: Cookies): User | undefined {
	const token = readCookie(cookies, 'pending-sign-in');
	if (!token) return;
	return db
		.select({ user: users })
		.from(pendingSignIns)
		.innerJoin(users, eq(users.id, pendingSignIns.userId))
		.where(and(eq(pendingSignIns.tokenHash, sha256(token)), gt(pendingSignIns.createdAt, oldest())))
		.get()?.user;
}

export function endPendingSignIn(db: Db, cookies: Cookies) {
	const token = readCookie(cookies, 'pending-sign-in');
	if (!token) return;
	db.delete(pendingSignIns)
		.where(eq(pendingSignIns.tokenHash, sha256(token)))
		.run();
	deleteCookie(cookies, 'pending-sign-in');
}

const oldest = () => new Date(Date.now() - MAX_AGE);
