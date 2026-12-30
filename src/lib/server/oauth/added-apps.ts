/**
 * Apps a person has added: any app that speaks MCP with OAuth and takes a typed-in client ID and
 * secret. Unlike the apps in `apps.ts`, each belongs to one person, who is the only one who can
 * approve it. The database has only the hash of its secret.
 *
 * This is part of the password reset command, which runs on plain Node.
 */
import { and, desc, eq } from 'drizzle-orm';
import { newToken, sha256 } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { addedApps, connections } from '../db/schema.ts';

export type AddedApp = typeof addedApps.$inferSelect;

const MAX_ADDRESS_LENGTH = 2000;

/** What's wrong with a redirect address, or undefined if it will do. It's never fetched. */
export function redirectAddressProblem(address: string): string | undefined {
	if (address.length > MAX_ADDRESS_LENGTH) return 'That address is too long.';
	// A browser would quietly mend some of these, such as a third slash, and the app's address has to
	// match exactly.
	if (
		!/^https:\/\/[^/]/i.test(address) ||
		/[\s\p{Cc}\\]/u.test(address) ||
		!URL.canParse(address)
	) {
		return 'Enter a whole address that starts with https://, with no spaces.';
	}
	if (address.includes('#')) return "The address can't have a # in it.";
	const { username, password } = new URL(address);
	// The parser drops an empty username, as in https://@example.com, so the text is checked too.
	const [host] = address.slice('https://'.length).split(/[/?]/);
	if (username || password || host.includes('@')) {
		return "The address can't have a username or password in it.";
	}
}

/** Adds an app. The secret is returned here and nowhere else. */
export function addApp(db: Db, app: Pick<AddedApp, 'userId' | 'name' | 'redirectUri'>) {
	const secret = newToken();
	const { id } = db
		.insert(addedApps)
		.values({ ...app, secretHash: sha256(secret) })
		.returning()
		.get();
	return { id, secret };
}

/** An added app, whoever's it is. For the OAuth server, which checks its secret. */
export const findAddedApp = (db: Db, id: string): AddedApp | undefined =>
	db.select().from(addedApps).where(eq(addedApps.id, id)).get();

const own = (userId: number, id: string) => and(eq(addedApps.id, id), eq(addedApps.userId, userId));

export const findOwnAddedApp = (db: Db, userId: number, id: string): AddedApp | undefined =>
	db.select().from(addedApps).where(own(userId, id)).get();

/** A person's added apps, newest first. */
export const listAddedApps = (db: Db, userId: number): AddedApp[] =>
	db
		.select()
		.from(addedApps)
		.where(eq(addedApps.userId, userId))
		.orderBy(desc(addedApps.createdAt))
		.all();

/** Changes the redirect address of one of a person's own apps. False if they have no such app. */
export function setRedirectAddress(db: Db, userId: number, id: string, redirectUri: string) {
	return db.update(addedApps).set({ redirectUri }).where(own(userId, id)).run().changes === 1;
}

/**
 * Removes one of a person's own apps, with its connections and their tokens. False if they have no
 * such app.
 */
export function removeOwnAddedApp(db: Db, userId: number, id: string): boolean {
	return db.transaction(() => {
		if (!findOwnAddedApp(db, userId, id)) return false;
		db.delete(connections)
			.where(and(eq(connections.userId, userId), eq(connections.appId, id)))
			.run();
		db.delete(addedApps).where(own(userId, id)).run();
		return true;
	});
}

/** Removes every app a person added. Their connections are ended separately. */
export function removeAllAddedApps(db: Db, userId: number) {
	db.delete(addedApps).where(eq(addedApps.userId, userId)).run();
}
