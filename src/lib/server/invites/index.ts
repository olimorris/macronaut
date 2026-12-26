import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
	createAccount,
	type AccountProblems,
	type NewAccount,
	type User
} from '../auth/accounts.ts';
import { newToken, sha256 } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { invites } from '../db/schema.ts';

/** How long a link works for, in days. */
export const INVITE_DAYS = 3;

export type InviteState = 'open' | 'used' | 'cancelled' | 'expired' | 'unknown';

/** Makes an invite. The token is only in what this returns, because the database has its hash. */
export function createInvite(db: Db) {
	const token = newToken();
	const createdAt = new Date();
	const expiresAt = new Date(createdAt.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000);
	const { id } = db
		.insert(invites)
		.values({ tokenHash: sha256(token), createdAt, expiresAt })
		.returning()
		.get();
	return { id, token, expiresAt };
}

/** The invites that still work, newest first. */
export const openInvites = (db: Db) =>
	db
		.select({ id: invites.id, createdAt: invites.createdAt, expiresAt: invites.expiresAt })
		.from(invites)
		.where(isOpen())
		.orderBy(desc(invites.createdAt), desc(invites.id))
		.all();

/** Stops an invite working. Returns false if it had already stopped. */
export const cancelInvite = (db: Db, id: number) =>
	db
		.update(invites)
		.set({ cancelledAt: new Date() })
		.where(and(eq(invites.id, id), isOpen()))
		.run().changes === 1;

/** Whether a link works, or why it doesn't. Looking doesn't use it up. */
export function inviteState(db: Db, token: string): InviteState {
	const invite = db
		.select()
		.from(invites)
		.where(eq(invites.tokenHash, sha256(token)))
		.get();
	if (!invite) return 'unknown';
	if (invite.usedAt) return 'used';
	if (invite.cancelledAt) return 'cancelled';
	return invite.expiresAt.getTime() > Date.now() ? 'open' : 'expired';
}

/** Creates an account for whoever has the link, and uses the link up. */
export async function acceptInvite(
	db: Db,
	token: string,
	account: Omit<NewAccount, 'role'>
): Promise<
	{ user: User } | { state: Exclude<InviteState, 'open'> } | { problems: AccountProblems }
> {
	// Checked first, so that a dead link can't be used to find out which usernames are taken.
	const before = inviteState(db, token);
	if (before !== 'open') return { state: before };

	const result = await createAccount(db, { ...account, role: 'member' }, () => claim(db, token));
	if ('user' in result) return result;

	// It may have stopped working while the password was being hashed.
	const after = inviteState(db, token);
	return after === 'open' ? result : { state: after };
}

/** Uses the invite up, if it still works. */
const claim = (db: Db, token: string) =>
	db
		.update(invites)
		.set({ usedAt: new Date() })
		.where(and(eq(invites.tokenHash, sha256(token)), isOpen()))
		.run().changes === 1;

const isOpen = () =>
	and(isNull(invites.usedAt), isNull(invites.cancelledAt), gt(invites.expiresAt, new Date()));
