import type { Cookies } from '@sveltejs/kit';
import { eq, lte, or } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { sessions, users } from '../db/schema.ts';
import { deleteCookie, readCookie, setCookie } from './cookies.ts';
import { newToken, sha256 } from './tokens.ts';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** A session ends after this long without use... */
const MAX_IDLE = 90 * DAY;
/** ...or this long after sign-in, however much it's used. */
const MAX_AGE = 365 * DAY;

/**
 * Signs this device in. This is the only place that creates a session. Don't call it to sign
 * someone in: call `finishSignIn`, which has the step before it.
 */
export function startSession(db: Db, cookies: Cookies, userId: number) {
	endSession(db, cookies);
	db.delete(sessions).where(hasEnded()).run();

	const token = newToken();
	const now = new Date();
	db.insert(sessions)
		.values({ tokenHash: sha256(token), userId, createdAt: now, lastUsedAt: now })
		.run();
	setCookie(cookies, 'session', token);
}

/** Who this device is signed in as, or null. Counts as using the session. */
export function signedInUser(db: Db, cookies: Cookies): App.Locals['user'] {
	const token = readCookie(cookies, 'session');
	if (!token) return null;

	const tokenHash = sha256(token);
	const found = db
		.select({
			user: { id: users.id, username: users.username, role: users.role },
			createdAt: sessions.createdAt,
			lastUsedAt: sessions.lastUsedAt
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.tokenHash, tokenHash))
		.get();
	if (!found) return null;

	const now = Date.now();
	const idle = now - found.lastUsedAt.getTime();
	if (idle >= MAX_IDLE || now - found.createdAt.getTime() >= MAX_AGE) return null;

	// One write a minute is enough to count the days, and saves one on every request.
	if (idle >= MINUTE) {
		db.update(sessions)
			.set({ lastUsedAt: new Date(now) })
			.where(eq(sessions.tokenHash, tokenHash))
			.run();
	}
	return found.user;
}

/** How this device's session is stored, or undefined if it has none. */
export function sessionHash(cookies: Cookies) {
	const token = readCookie(cookies, 'session');
	return token ? sha256(token) : undefined;
}

/** Signs this device out. */
export function endSession(db: Db, cookies: Cookies) {
	const token = readCookie(cookies, 'session');
	if (!token) return;
	db.delete(sessions)
		.where(eq(sessions.tokenHash, sha256(token)))
		.run();
	deleteCookie(cookies, 'session');
}

/** Signs a person out on every device. */
export function endAllSessions(db: Db, userId: number) {
	db.delete(sessions).where(eq(sessions.userId, userId)).run();
}

function hasEnded() {
	const now = Date.now();
	return or(
		lte(sessions.lastUsedAt, new Date(now - MAX_IDLE)),
		lte(sessions.createdAt, new Date(now - MAX_AGE))
	);
}
