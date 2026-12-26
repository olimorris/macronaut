/**
 * Connections: which apps each person has allowed, and the codes and tokens those apps hold. The
 * database has only the hashes of codes and tokens.
 */
import { and, desc, eq, isNull, lte, or } from 'drizzle-orm';
import { sha256 } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { connections, connectionTokens } from '../db/schema.ts';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** A connection ends after this long without use... */
const MAX_IDLE = 90 * DAY;
/** ...or this long after it was approved, however much it's used. */
const MAX_AGE = 365 * DAY;

export type Connection = typeof connections.$inferSelect;
export type TokenKind = (typeof connectionTokens.$inferSelect)['kind'];

/** Saves that a person has allowed an app to do what `scope` says. */
export function startConnection(
	db: Db,
	approved: Pick<Connection, 'userId' | 'appId' | 'appName' | 'scope'>
): Connection {
	const now = new Date();
	db.delete(connections)
		.where(
			or(
				lte(connections.lastUsedAt, new Date(now.getTime() - MAX_IDLE)),
				lte(connections.createdAt, new Date(now.getTime() - MAX_AGE))
			)
		)
		.run();
	return db
		.insert(connections)
		.values({ ...approved, createdAt: now, lastUsedAt: now })
		.returning()
		.get();
}

/** Ends a connection. Its codes and tokens go with it, so the app's next request is refused. */
export function endConnection(db: Db, id: string) {
	db.delete(connections).where(eq(connections.id, id)).run();
}

/** Ends one of a person's own connections. False if they have no such connection. */
export function endOwnConnection(db: Db, userId: number, id: string): boolean {
	if (findConnection(db, id)?.userId !== userId) return false;
	endConnection(db, id);
	return true;
}

/** Ends every connection a person has. */
export function endAllConnections(db: Db, userId: number) {
	db.delete(connections).where(eq(connections.userId, userId)).run();
}

/** A person's connections that haven't ended, newest first. */
export const listConnections = (db: Db, userId: number): Connection[] =>
	db
		.select()
		.from(connections)
		.where(eq(connections.userId, userId))
		.orderBy(desc(connections.createdAt))
		.all()
		.filter((connection) => !hasEnded(connection));

/** A connection that hasn't ended. */
export function findConnection(db: Db, id: string): Connection | undefined {
	const found = db.select().from(connections).where(eq(connections.id, id)).get();
	return found && !hasEnded(found) ? found : undefined;
}

export const connectionEnd = ({ createdAt }: Connection) => new Date(createdAt.getTime() + MAX_AGE);

function hasEnded({ createdAt, lastUsedAt }: Connection) {
	const now = Date.now();
	return now - lastUsedAt.getTime() >= MAX_IDLE || now - createdAt.getTime() >= MAX_AGE;
}

function countAsUsed(db: Db, id: string) {
	db.update(connections).set({ lastUsedAt: new Date() }).where(eq(connections.id, id)).run();
}

export function saveToken(
	db: Db,
	token: string,
	values: Omit<typeof connectionTokens.$inferInsert, 'tokenHash' | 'usedAt'>
) {
	db.delete(connectionTokens).where(lte(connectionTokens.expiresAt, new Date())).run();
	db.insert(connectionTokens)
		.values({ ...values, tokenHash: sha256(token) })
		.run();
	countAsUsed(db, values.connectionId);
}

const isToken = (kind: TokenKind, token: string) =>
	and(eq(connectionTokens.tokenHash, sha256(token)), eq(connectionTokens.kind, kind));

export const findToken = (db: Db, kind: TokenKind, token: string) =>
	db.select().from(connectionTokens).where(isToken(kind, token)).get();

/** Uses a code or refresh token up. False if it already was, even by a request at the same time. */
export function useToken(db: Db, kind: TokenKind, token: string): boolean {
	const { changes } = db
		.update(connectionTokens)
		.set({ usedAt: new Date() })
		.where(and(isToken(kind, token), isNull(connectionTokens.usedAt)))
		.run();
	return changes === 1;
}

export function deleteToken(db: Db, kind: TokenKind, token: string) {
	db.delete(connectionTokens).where(isToken(kind, token)).run();
}

/** What an access token opens, or undefined if it's no good. Counts as using the connection. */
export function openWithAccessToken(db: Db, token: string) {
	const found = findToken(db, 'access', token);
	if (!found || found.expiresAt.getTime() <= Date.now()) return;
	const connection = findConnection(db, found.connectionId);
	if (!connection) return;

	// One write a minute is enough to count the days, and saves one on every request.
	if (Date.now() - connection.lastUsedAt.getTime() >= MINUTE) countAsUsed(db, connection.id);
	return { connection, details: found.details, expiresAt: found.expiresAt };
}
