/**
 * Takes a weight from a scale, through IFTTT or anything else that can send JSON. It's open without
 * signing in, and asks for a username and that person's weight code instead. See ADR 0031.
 *
 * The answers say nothing about the person, or which part of the username and code was wrong.
 */
import { json } from '@sveltejs/kit';
import { visitorAddress } from '#lib/server/auth/address.ts';
import { addressLimit, forWeightCodes, startGuess, waitMessage } from '#lib/server/auth/limits.ts';
import { getDb } from '#lib/server/db/index.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { openWithWeightCode } from '#lib/server/keys/weight-codes.ts';
import { readReading } from '#lib/server/weight/reading.ts';
import { addReading } from '#lib/server/weight/weights.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { request } = event;
	const code = /^Bearer +(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
	// The error for a body that isn't JSON quotes it, so it's dropped here and never logged.
	const body = await request.json().catch(() => undefined);

	const db = getDb();
	const limit = forWeightCodes(addressLimit(visitorAddress(event)));
	const guess = startGuess(db, [limit]);
	if ('wait' in guess) {
		return json(
			{ message: waitMessage(guess.wait) },
			{ status: 429, headers: { 'retry-after': String(Math.ceil(guess.wait / 1000)) } }
		);
	}

	if (body === undefined) {
		// No code was checked, so this gives nothing away and isn't a guess.
		guess.takeBack(limit);
		return json({ message: "The body isn't valid JSON." }, { status: 400 });
	}

	const username = body?.username;
	const userId =
		code && typeof username === 'string' ? openWithWeightCode(db, username, code) : undefined;
	if (!userId) {
		return json({ message: 'The username or weight code is wrong.' }, { status: 401 });
	}
	// Other wrong attempts from this address still count, as they do for sign-in.
	guess.takeBack(limit);

	const read = readReading(body, userId, todayFor(db, userId).timeZone ?? 'UTC');
	if ('problem' in read) return json({ message: read.problem }, { status: 400 });

	addReading(db, { ...read.reading, userId });
	return json({ saved: true });
};
