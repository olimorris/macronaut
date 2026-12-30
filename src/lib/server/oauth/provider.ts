/**
 * The OAuth server. `oidc-provider` does the protocol: checking requests, PKCE, codes, tokens and
 * their rotation. This file gives it Macronaut's rules and its database, and carries requests to it.
 *
 * It has pages and browser sessions of its own, which aren't used. Macronaut's sign-in and approval
 * page do that part, in `approval.ts`.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { generateKeyPairSync, timingSafeEqual } from 'node:crypto';
import { ServerResponse, type IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { eq } from 'drizzle-orm';
import Provider, { errors, type Adapter, type AdapterPayload } from 'oidc-provider';
import { sha256 } from '../auth/tokens.ts';
import { getDb } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { findAddedApp } from './added-apps.ts';
import type { Addresses } from './address.ts';
import { allowedApps } from './apps.ts';
import {
	connectionEnd,
	deleteToken,
	endConnection,
	findConnection,
	findToken,
	saveToken,
	useToken,
	type TokenKind
} from './connections.ts';
import { fetchDetails, isGemini } from './gemini.ts';
import { knownScopes, permissionsWithin, SCOPES } from './scopes.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const AUTHORIZE_PATH = '/oauth/authorize';

/** Whether anyone here can be asked to approve this app: Claude, ChatGPT or Gemini. */
export const isBuiltIn = (id: string) => allowedApps.includes(id) || isGemini(id);

/** What an app is asking for, once the library has checked the request. */
export interface AppRequest {
	appId: string;
	appName: string;
	redirectUri: string;
	scope: string;
}

/** What one exchange with the library leaves behind. Nothing here is stored. */
export class Exchange {
	/** Who's signed in, for a request from their browser. Only they can approve the apps they added. */
	constructor(readonly userId?: number) {}

	/** The library's own session and request records, which it expects to find again. */
	records = new Map<string, AdapterPayload>();
	cookies = new Map<string, string>();
	request?: AppRequest;
	problem?: errors.OIDCProviderError;
}

const exchanges = new AsyncLocalStorage<Exchange>();

let current: { addresses: Addresses; provider: Provider } | undefined;

/** The OAuth server for this install's addresses. It's made once. */
export function oauthProvider(addresses: Addresses): Provider {
	if (current?.addresses.origin !== addresses.origin) {
		current = { addresses, provider: createProvider(addresses) };
	}
	return current.provider;
}

function createProvider({ origin, mcp }: Addresses) {
	const provider = new Provider(origin, {
		adapter: (model) => adapterFor(model, mcp),
		routes: {
			authorization: AUTHORIZE_PATH,
			token: '/oauth/token',
			revocation: '/oauth/revoke'
		},
		features: {
			clientIdMetadataDocument: {
				enabled: true,
				ack: 'draft-03',
				// The token and revocation endpoints are public, so they never cause a fetch.
				allowFetch: (ctx, id) => isApproval(ctx.oidc.route) && isBuiltIn(id),
				allowClient: (_ctx, client) => isBuiltIn(client.clientId)
			},
			resourceIndicators: {
				enabled: true,
				defaultResource: () => mcp,
				useGrantedResource: () => true,
				getResourceServerInfo(_ctx, resource) {
					if (resource !== mcp) throw new errors.InvalidTarget();
					return { scope: SCOPES.join(' '), accessTokenFormat: 'opaque' };
				}
			},
			revocation: { enabled: true },
			devInteractions: { enabled: false },
			dPoP: { enabled: false },
			pushedAuthorizationRequests: { enabled: false },
			rpInitiatedLogout: { enabled: false },
			userinfo: { enabled: false }
		},
		// Only plain OAuth is offered, so no ID token is ever signed. The library won't accept an app
		// without a key to sign them with, so it gets one that lasts until the server stops.
		jwks: {
			keys: [
				generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' })
			]
		},
		// Naming ours here would make Allow lead back to the approval page. See `fetchDetails` too.
		scopes: [],
		fetch: fetchDetails,
		responseTypes: ['code'],
		// Built-in apps send no secret. Added apps send theirs either way.
		clientAuthMethods: ['none', 'client_secret_basic', 'client_secret_post'],
		clientDefaults: {
			token_endpoint_auth_method: 'none',
			id_token_signed_response_alg: 'ES256'
		},
		pkce: { required: () => true },
		allowOmittingSingleRegisteredRedirectUri: false,
		clockTolerance: 0,
		ttl: {
			AuthorizationCode: 5 * MINUTE,
			AccessToken: HOUR,
			// The connection ends first. The spare day covers use of the last access token.
			// One that isn't replaced has to last as long as a connection can.
			RefreshToken: (_ctx, _token, client) => (replacesRefreshToken(client) ? 91 * DAY : 366 * DAY),
			Interaction: MINUTE,
			Session: MINUTE
		},
		issueRefreshToken: (_ctx, client) => client.grantTypeAllowed('refresh_token'),
		rotateRefreshToken: (ctx) => replacesRefreshToken(ctx.oidc.client!),
		expiresWithSession: () => false,
		revokeGrantPolicy: () => true,
		findAccount(_ctx, id) {
			const user = getDb()
				.select({ id: users.id })
				.from(users)
				.where(eq(users.id, Number(id)))
				.get();
			return user && { accountId: id, claims: () => ({ sub: id }) };
		},
		interactions: {
			// The library calls this when the request is sound and a person has to decide.
			async url(ctx, interaction) {
				const { client, params } = ctx.oidc;
				const redirectUri = String(params?.redirect_uri);
				// The library lets some apps use another port on their own computer.
				if (!client?.redirectUris?.includes(redirectUri)) throw new errors.InvalidRedirectUri();
				const scope = knownScopes(String(params?.scope ?? '')).join(' ');
				if (permissionsWithin(scope).length === 0)
					throw new errors.InvalidScope('no permission that this server has was asked for', '');

				// The rest are dropped here, once the library has checked the whole request. Otherwise it
				// would look for them in the connection after Allow, and ask again instead of giving a code.
				interaction.params.scope = scope;
				await interaction.persist();

				exchanges.getStore()!.request = {
					appId: client.clientId,
					appName: client.clientName || new URL(client.clientId).host,
					redirectUri,
					scope
				};
				return AUTHORIZE_PATH;
			}
		},
		renderError(ctx, _out, error) {
			exchanges.getStore()!.problem = error as errors.OIDCProviderError;
			ctx.body = '';
		}
	});

	// Only the hash of a secret is stored, so the app is given that, and what it sends is hashed.
	Object.assign(provider.Client.prototype, {
		compareClientSecret(this: { clientSecret: string }, sent: string) {
			return timingSafeEqual(Buffer.from(sha256(sent)), Buffer.from(this.clientSecret));
		}
	});

	provider.on('server_error', (_ctx, error) => {
		// A failed query's own message has its values in it, so this logs only the reason.
		const reason = error.cause instanceof Error ? error.cause.message : error.message;
		console.error(`Connecting an app failed: ${reason}`);
	});
	return provider;
}

/**
 * Whether using an app's refresh token replaces it. An added app keeps its own, and using it also
 * takes the app's secret (ADR 0064). Gemini keeps its own with no secret, because Google's guide
 * says a server must return the same one (ADR 0065).
 */
const replacesRefreshToken = (app: { clientId: string; clientAuthMethod?: string }) =>
	app.clientAuthMethod === 'none' && !isGemini(app.clientId);

const isApproval = (route: string) => route === 'authorization' || route === 'resume';

const tokenKinds: Record<string, TokenKind> = {
	AuthorizationCode: 'code',
	AccessToken: 'access',
	RefreshToken: 'refresh'
};

function adapterFor(model: string, resource: string): Adapter {
	const missing = () => {
		throw new Error(`Macronaut doesn't store ${model} records`);
	};
	const base: Adapter = {
		upsert: async () => missing(),
		find: async () => undefined,
		findByUserCode: async () => undefined,
		findByUid: async () => undefined,
		consume: async () => missing(),
		destroy: async () => missing(),
		revokeByGrantId: async (id) => endConnection(getDb(), id)
	};

	if (model in tokenKinds) return { ...base, ...tokenAdapter(tokenKinds[model]) };
	if (model === 'Grant') return { ...base, ...connectionAdapter(resource) };
	if (model === 'Client') return { ...base, find: async (id) => storedApp(id) };
	if (model === 'Session' || model === 'Interaction') {
		const records = () => exchanges.getStore()!.records;
		return {
			...base,
			upsert: async (id, payload) => void records().set(id, payload),
			find: async (id) => records().get(id),
			findByUid: async (uid) => [...records().values()].find((record) => record.uid === uid),
			destroy: async (id) => void records().delete(id)
		};
	}
	return base;
}

/** Codes and tokens. The library's ID for one is the code or token itself, so it's taken out. */
function tokenAdapter(kind: TokenKind): Partial<Adapter> {
	return {
		async upsert(token, { grantId, ...payload }, expiresIn) {
			const details = { ...payload };
			delete details.jti;
			const expiresAt = new Date(Date.now() + expiresIn! * 1000);
			saveToken(getDb(), token, { kind, connectionId: grantId!, expiresAt, details });
		},
		async find(token) {
			const found = findToken(getDb(), kind, token);
			if (!found) return;
			const used = found.usedAt ? { consumed: Math.floor(found.usedAt.getTime() / 1000) } : {};
			return { ...found.details, ...used, jti: token, grantId: found.connectionId };
		},
		async consume(token) {
			if (!useToken(getDb(), kind, token)) {
				throw new errors.InvalidGrant('it was used by another request at the same time');
			}
		},
		destroy: async (token) => deleteToken(getDb(), kind, token)
	};
}

/** The library calls a connection a grant. `approval.ts` creates it. */
const connectionAdapter = (resource: string): Partial<Adapter> => ({
	async find(id) {
		const connection = findConnection(getDb(), id);
		if (!connection) return;
		return {
			jti: id,
			kind: 'Grant',
			iat: Math.floor(connection.createdAt.getTime() / 1000),
			exp: Math.floor(connectionEnd(connection).getTime() / 1000),
			accountId: String(connection.userId),
			clientId: connection.appId,
			resources: { [resource]: connection.scope }
		};
	},
	destroy: async (id) => endConnection(getDb(), id)
});

/**
 * An app the library doesn't have to fetch.
 *
 * A built-in app is answered here only for the token and revocation endpoints. Its published details
 * were checked when the person approved it, and the code remembers the redirect address. So these
 * need no fetch, and an app whose connection has ended still gets the error that tells it to ask
 * again. An added app is answered everywhere, but for a request to connect only to its owner. To
 * anyone else it doesn't exist, so they're never sent to its address.
 */
function storedApp(id: string): AdapterPayload | undefined {
	const route = Provider.ctx?.oidc.route;
	if (!route) return;
	const grant_types = ['authorization_code', 'refresh_token'];
	const details = { client_id: id, response_types: ['code' as const], grant_types };
	if (isBuiltIn(id)) {
		return isApproval(route) ? undefined : { ...details, redirect_uris: [id] };
	}

	const added = findAddedApp(getDb(), id);
	if (!added?.redirectUri) return;
	if (isApproval(route) && added.userId !== exchanges.getStore()!.userId) return;
	return {
		...details,
		client_name: added.name,
		redirect_uris: [added.redirectUri],
		// Either way of sending the secret is then accepted.
		token_endpoint_auth_method: 'client_secret_basic',
		client_secret: added.secretHash
	};
}

interface AppMessage {
	method: 'GET' | 'POST';
	/** The path and query. */
	path: string;
	headers?: Record<string, string>;
	body?: string;
}

/**
 * Sends a request to the library and returns its reply. The library works on Node's request and
 * response objects, which SvelteKit doesn't pass on, so this makes a pair. The host is the install's
 * own, whatever the real request said.
 */
export async function askProvider(
	addresses: Addresses,
	{ method, path, headers, body }: AppMessage,
	exchange = new Exchange()
): Promise<Response> {
	const { req, res } = nodePair(addresses, exchange, { method, path, headers, body });
	let reply = '';
	res.end = ((chunk?: string | Uint8Array) => {
		if (chunk) reply = Buffer.from(chunk as Uint8Array).toString();
		return res;
	}) as typeof res.end;

	await exchanges.run(exchange, () => oauthProvider(addresses).callback()(req, res));

	const sent = new Headers();
	for (const [name, value] of Object.entries(res.getHeaders())) {
		for (const one of [value].flat()) {
			if (name === 'set-cookie') keepCookie(exchange, String(one));
			else sent.append(name, String(one));
		}
	}
	return new Response(reply || null, { status: res.statusCode, headers: sent });
}

/**
 * Records what the person decided, and returns the path that carries it out. `scope` is what they
 * allowed. The library then treats it as all the app asked for. Otherwise it would look for the rest
 * in the connection, and ask again instead of giving a code.
 */
export async function decide(
	addresses: Addresses,
	exchange: Exchange,
	result: Parameters<Provider['interactionResult']>[2],
	scope?: string
): Promise<string> {
	const { req, res } = nodePair(addresses, exchange, { method: 'GET', path: AUTHORIZE_PATH });
	const next = await exchanges.run(exchange, async () => {
		const provider = oauthProvider(addresses);
		if (scope) {
			const interaction = await provider.interactionDetails(req, res);
			interaction.params.scope = scope;
			await interaction.persist();
		}
		return provider.interactionResult(req, res, result);
	});
	return new URL(next).pathname;
}

function nodePair(
	{ origin }: Addresses,
	{ cookies }: Exchange,
	{ method, path, headers, body }: AppMessage
) {
	const { host, protocol } = new URL(origin);
	const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), {
		method,
		url: path,
		httpVersion: '1.1',
		httpVersionMajor: 1,
		httpVersionMinor: 1,
		headers: {
			...headers,
			host,
			...(body && { 'content-length': String(Buffer.byteLength(body)) }),
			cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')
		},
		socket: { encrypted: protocol === 'https:', remoteAddress: '127.0.0.1' }
	}) as unknown as IncomingMessage;
	return { req, res: new ServerResponse(req) };
}

function keepCookie({ cookies }: Exchange, header: string) {
	const [, name, value] = /^([^=]+)=([^;]*)/.exec(header) ?? [];
	if (value) cookies.set(name, value);
	else cookies.delete(name);
}
