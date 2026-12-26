import type { Cookies } from '@sveltejs/kit';
import { and, eq, lte } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { knownDevices } from '../db/schema.ts';
import { readCookie, setCookie } from './cookies.ts';
import { newToken, sha256 } from './tokens.ts';

/** As long as a browser will keep the cookie. */
const FORGET_AFTER = 400 * 24 * 60 * 60 * 1000;

/** This device's ID if it has signed in to the account before. It outlives signing out. */
export function knownDevice(db: Db, cookies: Cookies, userId: number): string | undefined {
	const token = readCookie(cookies, 'device');
	if (!token) return;
	return db
		.select({ id: knownDevices.tokenHash })
		.from(knownDevices)
		.where(and(eq(knownDevices.tokenHash, sha256(token)), eq(knownDevices.userId, userId)))
		.get()?.id;
}

/** Records that this device has signed in to the account. One device can know several accounts. */
export function rememberDevice(db: Db, cookies: Cookies, userId: number) {
	const now = new Date();
	db.delete(knownDevices)
		.where(lte(knownDevices.lastSignInAt, new Date(now.getTime() - FORGET_AFTER)))
		.run();

	let token = readCookie(cookies, 'device');
	// Only a token this server made is kept, so nobody can choose one for someone else's browser.
	if (!token || !isKnown(db, token)) token = newToken();

	db.insert(knownDevices)
		.values({ tokenHash: sha256(token), userId, lastSignInAt: now })
		.onConflictDoUpdate({
			target: [knownDevices.tokenHash, knownDevices.userId],
			set: { lastSignInAt: now }
		})
		.run();
	setCookie(cookies, 'device', token);
}

const isKnown = (db: Db, token: string) =>
	db
		.select()
		.from(knownDevices)
		.where(eq(knownDevices.tokenHash, sha256(token)))
		.get() !== undefined;
