import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { OAuthClientProvider } from '@modelcontextprotocol/client';
import { handle } from '../../../hooks.server.ts';
import { GET as describeOAuth } from '../../../routes/.well-known/oauth-authorization-server/+server.ts';
import { GET as describeMcp } from '../../../routes/.well-known/oauth-protected-resource/+server.ts';
import { fallback as mcp } from '../../../routes/mcp/+server.ts';
import { actions, load } from '../../../routes/oauth/authorize/+page.server.ts';
import { POST as revoke } from '../../../routes/oauth/revoke/+server.ts';
import { POST as token } from '../../../routes/oauth/token/+server.ts';
import { PASSWORD, type Device } from '../auth/testing.ts';

/** Set-up shared by the tests of connecting an app. Requests come through the hook, as real ones do. */

export const ORIGIN = 'https://food.example.com';

const routes: Record<string, (event: never) => unknown> = {
	'/mcp': mcp,
	'/oauth/token': token,
	'/oauth/revoke': revoke,
	'/.well-known/oauth-authorization-server': describeOAuth,
	'/.well-known/oauth-protected-resource': describeMcp,
	'/.well-known/oauth-protected-resource/mcp': describeMcp
};

/** A request from an app's server. It has no cookies and no `Origin`. */
export async function appFetch(input: string | URL | Request, init?: RequestInit) {
	const request = new Request(input, init);
	// The host a proxy passes on can be anything, and mustn't matter.
	const url = new URL(new URL(request.url).pathname, 'http://made-up-host');
	return send({ request, url, cookies: { get: () => undefined }, locals: {} }, (event) => {
		const route = routes[url.pathname];
		return route ? (route(event) as Response) : new Response(null, { status: 404 });
	});
}

const send = async (
	event: object,
	resolve: (event: never) => Response | Promise<Response>
): Promise<Response> =>
	handle({ event: { isRemoteRequest: false, ...event } as never, resolve: resolve as never });

export interface Shown {
	/** The approval page's data, if it was shown. */
	page?: Record<string, unknown>;
	/** What came back when Allow was refused. The page is then shown again, so `page` is set too. */
	failed?: { scope: string; problems: { password?: string; code?: string } };
	/** Where the browser was sent. */
	to?: string;
	/** The status and message of an error page. */
	status?: number;
	message?: string;
	headers: Record<string, string>;
}

/** Opens an address an app gave, in a person's browser, or presses a button on the page. */
export async function visit(
	device: Device,
	address: string | URL,
	press?: 'allow' | 'refuse',
	/** The permission picked on the page. */
	scope?: string,
	/** What's typed in the fields. Only Allow sends it. */
	proof: { password?: string; code?: string } = { password: PASSWORD }
): Promise<Shown> {
	const { pathname, searchParams } = new URL(address, ORIGIN);
	const query = `${press ? `/${press}&` : ''}${searchParams}`;
	const headers: Record<string, string> = {};
	const event = {
		...device.event(
			`${pathname}?${query}`,
			press && { ...(scope && { scope }), ...(press === 'allow' && proof) }
		),
		setHeaders: (values: object) => Object.assign(headers, values)
	};
	let page: Shown['page'];
	let failed: Shown['failed'];
	try {
		await send(event, async (event) => {
			if (press) failed = ((await actions[press](event)) as { data: Shown['failed'] })?.data;
			// As SvelteKit does, the page is loaded again at the address the button sent to.
			if (!press || failed) page = (await load(event)) as Shown['page'];
			return new Response();
		});
		return { page, failed, headers };
	} catch (thrown) {
		if (isRedirect(thrown)) return { to: String(thrown.location), headers };
		if (isHttpError(thrown)) {
			return { status: thrown.status, message: thrown.body.message, headers };
		}
		throw thrown;
	}
}

/** What an app keeps between requests, for the MCP client library. */
export class TestApp implements OAuthClientProvider {
	redirectUrl: string;
	asked?: URL;
	saved?: { access_token: string; refresh_token?: string; expires_in?: number };
	verifier = '';
	client?: { client_id: string };

	constructor(public clientMetadataUrl: string) {
		this.redirectUrl = new URL('/callback', clientMetadataUrl).href;
	}

	/** The details the app publishes, with the same members as Claude's own. */
	get details() {
		return {
			client_id: this.clientMetadataUrl,
			client_name: 'Test App',
			client_uri: new URL(this.clientMetadataUrl).origin,
			redirect_uris: [this.redirectUrl],
			grant_types: [
				'authorization_code',
				'refresh_token',
				'urn:ietf:params:oauth:grant-type:jwt-bearer'
			],
			response_types: ['code'],
			token_endpoint_auth_method: 'none'
		};
	}

	get clientMetadata() {
		return { client_name: 'Test App', redirect_uris: [this.redirectUrl] };
	}
	state = () => 'the-state';
	clientInformation = () => this.client;
	saveClientInformation = (client: { client_id: string }) => void (this.client = client);
	tokens = () => this.saved as never;
	saveTokens = (tokens: never) => void (this.saved = tokens);
	redirectToAuthorization = (url: URL) => void (this.asked = url);
	saveCodeVerifier = (verifier: string) => void (this.verifier = verifier);
	codeVerifier = () => this.verifier;
}
