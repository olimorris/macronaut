/**
 * What a page holds so that something deleted can be put back. It's signed, so that it can only
 * restore what was deleted, and only for the person who deleted it. See ADRs 0036, 0040 and 0041.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Makes and reads the tokens for one kind of thing. Each kind has its own key, so one kind's token
 * can't restore another. The key is made afresh each time the server starts, so an Undo from before
 * that no longer works.
 */
export function undoTokens<T extends { userId: number; createdAt: Date }>() {
	const key = randomBytes(32);
	const sign = (body: string) => createHmac('sha256', key).update(body).digest();

	return {
		make(deleted: T): string {
			const body = Buffer.from(JSON.stringify(deleted)).toString('base64url');
			return `${body}.${sign(body).toString('base64url')}`;
		},

		/** What was deleted, or undefined if this isn't a token this person was given. */
		read(token: string, userId: number): T | undefined {
			const [body, signature = ''] = token.split('.');
			const [given, right] = [Buffer.from(signature, 'base64url'), sign(body)];
			if (given.length !== right.length || !timingSafeEqual(given, right)) return;

			const deleted = JSON.parse(Buffer.from(body, 'base64url').toString());
			if (deleted.userId !== userId) return;
			return { ...deleted, createdAt: new Date(deleted.createdAt) };
		}
	};
}
