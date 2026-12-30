/** What the addresses that apps call directly answer. The pages people see are in `src/routes/`. */
import { appAddresses, appsOffResponse } from './address.ts';
import { askProvider } from './provider.ts';
import { SCOPES } from './scopes.ts';

/** Tells an app which server gives out tokens for `/mcp`. */
export function describeMcp(): Response {
	const addresses = appAddresses();
	if (!addresses) return appsOffResponse();
	return Response.json({
		resource: addresses.mcp,
		authorization_servers: [addresses.origin],
		scopes_supported: SCOPES,
		bearer_methods_supported: ['header'],
		resource_name: 'Macronaut'
	});
}

/** The parts of the library's description that are about what Macronaut offers. */
const DESCRIBED = [
	'issuer',
	'authorization_endpoint',
	'token_endpoint',
	'revocation_endpoint',
	'response_types_supported',
	'grant_types_supported',
	'token_endpoint_auth_methods_supported',
	'code_challenge_methods_supported',
	'authorization_response_iss_parameter_supported',
	'client_id_metadata_document_supported'
];

/** Tells an app how to ask for tokens. */
export async function describeOAuth(): Promise<Response> {
	const addresses = appAddresses();
	if (!addresses) return appsOffResponse();
	const path = '/.well-known/oauth-authorization-server';
	const all = await (await askProvider(addresses, { method: 'GET', path })).json();
	return Response.json({
		...Object.fromEntries(DESCRIBED.map((name) => [name, all[name]])),
		scopes_supported: SCOPES,
		response_modes_supported: ['query'],
		// The revocation endpoint takes the same ways of proving who's asking as the token one.
		revocation_endpoint_auth_methods_supported: all.token_endpoint_auth_methods_supported
	});
}

/** Swaps a code or a refresh token for new tokens. */
export async function giveTokens(request: Request): Promise<Response> {
	const body = await request.text();
	const form = new URLSearchParams(body);
	// With PKCE, the library lets this be left out. A code should only work with its own address.
	if (form.get('grant_type') === 'authorization_code' && !form.has('redirect_uri')) {
		return Response.json(
			{ error: 'invalid_request', error_description: 'redirect_uri is missing' },
			{ status: 400, headers: { 'Cache-Control': 'no-store' } }
		);
	}
	return passOn('/oauth/token', request, body);
}

/** Ends the connection that a token belongs to, if the app asking holds it. */
export const revokeToken = async (request: Request) =>
	passOn('/oauth/revoke', request, await request.text());

async function passOn(path: string, request: Request, body: string): Promise<Response> {
	const addresses = appAddresses();
	if (!addresses) return appsOffResponse();
	const headers: Record<string, string> = { accept: 'application/json' };
	for (const name of ['content-type', 'authorization']) {
		const value = request.headers.get(name);
		if (value) headers[name] = value;
	}
	return askProvider(addresses, { method: 'POST', path, headers, body });
}
