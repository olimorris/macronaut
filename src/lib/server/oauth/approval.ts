/**
 * An app's request to connect, and the person's answer. The request is checked from scratch each
 * time, so nothing is stored until someone presses Allow.
 */
import { passwordHashOf } from '../auth/accounts.ts';
import type { Visitor } from '../auth/guesses.ts';
import { getDb, type Db } from '../db/index.ts';
import { withOwnProof, type Proof, type ProofProblems } from '../two-factor/manage.ts';
import { findOwnAddedApp } from './added-apps.ts';
import type { Addresses } from './address.ts';
import { allowedApps } from './apps.ts';
import { endConnection, startConnection } from './connections.ts';
import { askProvider, AUTHORIZE_PATH, decide, Exchange, type AppRequest } from './provider.ts';
import { permissionsWithin, SCOPES } from './scopes.ts';

export type Approval =
	/** Someone has to decide. */
	{ request: AppRequest } | Outcome;

type Outcome =
	/** Send the browser back to the app, with a code or an error. The library checked the address. */
	| { redirect: string }
	/** Show this here. The app or its address can't be trusted, so nobody is sent to it. */
	| { problem: string };

/** Checks a request to connect, for who's signed in. `query` is what the app put in the address. */
export async function openApproval(addresses: Addresses, query: URLSearchParams, userId: number) {
	return (await start(addresses, query, userId)).approval;
}

/**
 * Carries out what the person pressed. `scope` is the permission they picked. It has to be one they
 * were offered. Allowing needs `proof` that it's them, and `problems` says what was wrong with it.
 */
export async function answerApproval(
	addresses: Addresses,
	query: URLSearchParams,
	person: { id: number; username: string },
	answer: { allow: { scope: string; proof: Proof; visitor: Visitor } } | 'refuse'
): Promise<Outcome | { problems: ProofProblems }> {
	const db = getDb();
	const userId = person.id;
	const passwordHash = passwordHashOf(db, userId);
	const { approval, exchange } = await start(addresses, query, userId);
	if (!('request' in approval)) return approval;

	if (answer === 'refuse') {
		return finish(addresses, exchange, {
			error: 'access_denied',
			error_description: 'The person refused'
		});
	}

	const { appId, appName } = approval.request;
	const { scope, proof, visitor } = answer.allow;
	if (!permissionsWithin(approval.request.scope).some((offered) => offered.scope === scope)) {
		return { problem: 'That permission was not one of the choices. Go back and try again.' };
	}
	// Only now, so that a request that can't be allowed doesn't use up a 2FA code.
	const passwordUnchanged = () => passwordHashOf(db, userId) === passwordHash;
	const checked = await withOwnProof(db, visitor, person, proof, () =>
		// Checking the request can mean waiting for the app's server. A password reset in the meantime
		// ends every connection, so it has to stop this one too. So does removing the app.
		passwordUnchanged() && isStillThere(db, userId, appId)
			? startConnection(db, { userId, appId, appName, scope })
			: undefined
	);
	if ('problems' in checked) return checked;
	const connection = checked.done;
	if (!connection) {
		return {
			problem: passwordUnchanged()
				? 'This app has just been removed.'
				: 'Your password has just changed. Sign in and try again.'
		};
	}
	const { id } = connection;
	let hasCode = false;
	try {
		const result = await finish(
			addresses,
			exchange,
			{ login: { accountId: String(userId) }, consent: { grantId: id } },
			scope
		);
		hasCode = 'redirect' in result && givesCode(addresses, result.redirect);
		return result;
	} finally {
		// Without a code the app can't use the connection.
		if (!hasCode) endConnection(db, id);
	}
}

const isStillThere = (db: Db, userId: number, appId: string) =>
	allowedApps.includes(appId) || findOwnAddedApp(db, userId, appId) !== undefined;

/** Whether an address takes a code to the app. The library's own addresses are only paths. */
const givesCode = ({ origin }: Addresses, address: string) =>
	new URL(address, origin).searchParams.has('code');

async function start(
	addresses: Addresses,
	query: URLSearchParams,
	userId: number
): Promise<{ exchange: Exchange; approval: Approval }> {
	const asked = new URLSearchParams(query);
	// An app may leave out what it wants to do. The person is then offered every choice.
	if (!asked.has('scope')) asked.set('scope', SCOPES.join(' '));

	const exchange = new Exchange(userId);
	const added = findOwnAddedApp(getDb(), userId, asked.get('client_id') ?? '');
	// The library can't know an app with nowhere to answer, so this says what's missing.
	if (added && !added.redirectUri) {
		const problem = `${added.name} still needs its redirect address. Add it in Settings, under Connections, then try again from ${added.name}.`;
		return { exchange, approval: { problem } };
	}
	// This reply would have to be a page of the library's own.
	if ((asked.get('response_mode') ?? 'query') !== 'query') {
		return { exchange, approval: { problem: explain('unsupported_response_mode') } };
	}
	const response = await askProvider(
		addresses,
		{ method: 'GET', path: `${AUTHORIZE_PATH}?${asked}` },
		exchange
	);
	const { request } = exchange;
	return { exchange, approval: request ? { request } : outcome(exchange, response) };
}

async function finish(
	addresses: Addresses,
	exchange: Exchange,
	result: Parameters<typeof decide>[2],
	scope?: string
): Promise<Outcome> {
	const path = await decide(addresses, exchange, result, scope);
	return outcome(exchange, await askProvider(addresses, { method: 'GET', path }, exchange));
}

function outcome({ problem }: Exchange, response: Response): Outcome {
	const redirect = response.headers.get('location');
	if (redirect && !problem) return { redirect };
	return { problem: explain(problem?.error) };
}

function explain(error: string | undefined) {
	switch (error) {
		case 'invalid_client':
			return "Macronaut doesn't know this app, or couldn't read its details. Only Claude's web, desktop and phone apps, and ChatGPT, can connect. Add any other app first, in Settings under Connections.";
		case 'invalid_redirect_uri':
			return "It asked to send you to an address that isn't one of its own.";
		default:
			return 'Its request was incomplete or wrong. Go back to the app and try again.';
	}
}
