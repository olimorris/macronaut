/**
 * What the page holds so that a deleted weight can be put back. It's signed, so that it can only
 * restore what was deleted, and only for the person who deleted it. See ADR 0031.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Weight } from './weights.ts';

/** Made afresh each time the server starts, so an Undo from before that no longer works. */
const key = randomBytes(32);

const sign = (body: string) => createHmac('sha256', key).update(body).digest();

export function undoToken(weight: Weight): string {
	const body = Buffer.from(JSON.stringify(weight)).toString('base64url');
	return `${body}.${sign(body).toString('base64url')}`;
}

/** The deleted weight, or undefined if this isn't a token this person was given. */
export function readUndoToken(token: string, userId: number): Weight | undefined {
	const [body, signature = ''] = token.split('.');
	const [given, right] = [Buffer.from(signature, 'base64url'), sign(body)];
	if (given.length !== right.length || !timingSafeEqual(given, right)) return;

	const weight = JSON.parse(Buffer.from(body, 'base64url').toString());
	if (weight.userId !== userId) return;
	return { ...weight, createdAt: new Date(weight.createdAt) };
}
