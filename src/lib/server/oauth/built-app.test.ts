import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

/**
 * Runs the app as it's installed. The cross-site check depends on how the app is built, and
 * SvelteKit runs its own before our code, so tests of the hook alone can't show that this works.
 */

const CLAUDE = 'https://claude.ai/oauth/mcp-oauth-client-metadata';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const CHATGPT = 'https://chatgpt.com/oauth/client.json';
const CHATGPT_CALLBACK = 'https://chatgpt.com/connector_platform_oauth_redirect';
// Google makes one of these for each connection or person. This one is made up.
const GEMINI_NAME = 'user_bound_custom-mcp-0123456789abcdef01234567';
const GEMINI = `https://accountlinking.google.com/clientidmetadata/user_bound_provider/${GEMINI_NAME}`;
const GEMINI_CALLBACK = `https://oauth-redirect.googleusercontent.com/r/${GEMINI_NAME}`;
const PASSWORD = 'correct horse battery';

let folder: string;
let server: ChildProcess;
let origin: string;
let output = '';

/** What each app publishes about itself. ChatGPT's and Gemini's are as they were read. */
const documents = {
	[CLAUDE]: {
		client_id: CLAUDE,
		client_name: 'Claude',
		client_uri: 'https://claude.ai',
		redirect_uris: [CALLBACK],
		grant_types: [
			'authorization_code',
			'refresh_token',
			'urn:ietf:params:oauth:grant-type:jwt-bearer'
		],
		response_types: ['code'],
		token_endpoint_auth_method: 'none'
	},
	[CHATGPT]: {
		client_id: CHATGPT,
		client_uri: 'https://chatgpt.com/',
		client_ip_ranges_uri: 'https://openai.com/chatgpt-connectors-oauth.json',
		redirect_uris: [CHATGPT_CALLBACK],
		client_name: 'ChatGPT',
		logo_uri: 'https://persistent.oaistatic.com/sonic/misc/openai-logo.png',
		token_endpoint_auth_method: 'private_key_jwt',
		token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
		grant_types: [
			'authorization_code',
			'refresh_token',
			'urn:ietf:params:oauth:grant-type:jwt-bearer'
		],
		response_types: ['code'],
		token_endpoint_auth_signing_alg: 'RS256',
		jwks_uri: 'https://chatgpt.com/oauth/jwks.json'
	},
	[GEMINI]: {
		client_id: GEMINI,
		client_name: 'Google',
		logo_uri: 'https://www.gstatic.com/made-up/logo.png',
		redirect_uris: [
			GEMINI_CALLBACK,
			`https://oauth-redirect.googleusercontent.com/a/${GEMINI_NAME}`,
			`https://oauth-redirect-sandbox.googleusercontent.com/r/${GEMINI_NAME}`,
			`https://oauth-redirect-sandbox.googleusercontent.com/a/${GEMINI_NAME}`,
			`https://oauth-redirect-test.googleusercontent.com/r/${GEMINI_NAME}`,
			`https://oauth-redirect-test.googleusercontent.com/a/${GEMINI_NAME}`
		],
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		scope: 'log:read log:add log:manage',
		token_endpoint_auth_method: 'none'
	}
};

/** Stands in for the apps' own servers, and stops the app if it tries to reach anything else. */
const standIn = `
const documents = ${JSON.stringify(documents)};
globalThis.fetch = async (address) => {
	console.log('Fetched ' + address);
	if (!Object.hasOwn(documents, String(address))) process.exit(1);
	return Response.json(documents[String(address)]);
};`;

beforeAll(async () => {
	// A copy, so that this leaves the repo's own build alone.
	folder = mkdtempSync(join(tmpdir(), 'macronaut-'));
	for (const name of ['src', 'static', 'data', 'drizzle', 'package.json', 'tsconfig.json']) {
		cpSync(name, join(folder, name), { recursive: true });
	}
	cpSync('vite.config.ts', join(folder, 'vite.config.ts'));
	symlinkSync(resolve('node_modules'), join(folder, 'node_modules'));
	mkdirSync(join(folder, 'backups'));
	writeFileSync(join(folder, 'stand-in.mjs'), standIn);

	const env = { ...process.env, NODE_ENV: 'production', VITEST: undefined };
	const vite = resolve('node_modules/vite/bin/vite.js');
	const built = spawnSync(process.execPath, [vite, 'build'], { cwd: folder, env });
	if (built.status !== 0) throw new Error(`The build failed: ${built.stderr}`);

	const port = await freePort();
	origin = `http://localhost:${port}`;
	server = spawn(process.execPath, ['--import', './stand-in.mjs', 'build'], {
		cwd: folder,
		env: {
			...env,
			PORT: String(port),
			ORIGIN: origin,
			DATABASE_PATH: join(folder, 'test.db'),
			BACKUPS_PATH: join(folder, 'backups')
		}
	});
	server.stdout!.on('data', (data) => (output += data));
	server.stderr!.on('data', (data) => (output += data));
	await vi.waitFor(() => expect(output).toContain('Listening on'), { timeout: 20_000 });

	const code = /^ {4}([0-9A-Z-]+)$/m.exec(output)![1];
	const account = { code, username: 'Ann', email: '', password: PASSWORD };
	expect((await post('/setup', account, fromPage())).status).toBe(303);
}, 120_000);

afterAll(() => {
	server?.kill();
	rmSync(folder, { recursive: true, force: true });
});

function freePort() {
	return new Promise<number>((found) => {
		const probe = createServer().listen(0, () => {
			const { port } = probe.address() as AddressInfo;
			probe.close(() => found(port));
		});
	});
}

const cookies = new Map<string, string>();
const cookieHeader = () => [...cookies].map((pair) => pair.join('=')).join('; ');
/** The headers a browser sends with a form on one of the app's own pages. */
const fromPage = () => ({ origin, accept: 'text/html' });

/** Sends a form. Node's `fetch` adds no `Origin`, just as an app's server doesn't. */
async function post(path: string, form: Record<string, string>, headers = {}) {
	const reply = await fetch(origin + path, {
		method: 'POST',
		body: new URLSearchParams(form),
		redirect: 'manual',
		headers: { cookie: cookieHeader(), ...headers }
	});
	for (const cookie of reply.headers.getSetCookie()) {
		const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
		cookies.set(name, value);
	}
	return reply;
}

const madeUp = { grant_type: 'refresh_token', refresh_token: 'made-up', client_id: CLAUDE };

test('a token request with no Origin header is answered, and so is a revocation', async () => {
	const token = await post('/oauth/token', madeUp);
	expect(token.status).toBe(400);
	expect(await token.json()).toMatchObject({ error: 'invalid_grant' });

	expect((await post('/oauth/revoke', { token: 'made-up', client_id: CLAUDE })).status).toBe(200);
});

test.each(['/sign-in?/password', '/setup', '/oauth/authorize?/allow', '/oauth/token/more', '/mcp'])(
	'a form sent to %s from another site, or from nowhere, is refused',
	async (path) => {
		expect((await post(path, {})).status).toBe(403);
		expect((await post(path, {}, { origin: 'https://evil.example' })).status).toBe(403);
	}
);

/** Opens a page as the person who's signed in. */
const see = (path: string) => fetch(origin + path, { headers: { cookie: cookieHeader() } });

async function callTool(token: string, name: string, args: object) {
	const reply = await fetch(`${origin}/mcp`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${token}`,
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': '2025-11-25'
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name, arguments: args }
		})
	});
	return reply.text();
}

test('Claude can connect and read a day', async () => {
	const verifier = 'v'.repeat(43);
	const query = new URLSearchParams({
		client_id: CLAUDE,
		redirect_uri: CALLBACK,
		response_type: 'code',
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
		scope: 'log:read',
		state: 'the-state',
		resource: `${origin}/mcp`
	});
	const page = await see(`/oauth/authorize?${query}`);
	expect(page.headers.get('x-frame-options')).toBe('DENY');
	const action = /action="(\?\/allow[^"]+)"/.exec(await page.text())![1].replaceAll('&amp;', '&');

	const mistaken = await post(`/oauth/authorize${action}`, { password: 'wrong' }, fromPage());
	expect(mistaken.status).toBe(400);
	const again = await mistaken.text();
	expect(again).toContain("That isn't your password.");
	expect(again).toContain(`action="${action.replaceAll('&', '&amp;')}"`);

	const allowed = await post(`/oauth/authorize${action}`, { password: PASSWORD }, fromPage());
	const back = new URL(allowed.headers.get('location')!);
	expect(back.origin + back.pathname).toBe(CALLBACK);

	const reply = await post('/oauth/token', {
		grant_type: 'authorization_code',
		code: back.searchParams.get('code')!,
		client_id: CLAUDE,
		redirect_uri: CALLBACK,
		code_verifier: verifier,
		resource: `${origin}/mcp`
	});
	const { access_token } = await reply.json();
	const day = await callTool(access_token, 'read_day', { date: '2026-12-26' });

	expect(day).toContain('Nothing is logged for this day.');
	expect(output).not.toContain(access_token);
});

test('ChatGPT can connect with no secret, read a day, log food and refresh', async () => {
	const verifier = 'w'.repeat(43);
	const query = new URLSearchParams({
		client_id: CHATGPT,
		redirect_uri: CHATGPT_CALLBACK,
		response_type: 'code',
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
		scope: 'log:read log:add',
		state: 'the-state',
		resource: `${origin}/mcp`
	});
	const page = await (await see(`/oauth/authorize?${query}`)).text();
	expect(page.replace(/<!--.*?-->/g, '')).toContain('Let ChatGPT use Macronaut?');
	const action = /action="(\?\/allow[^"]+)"/.exec(page)![1].replaceAll('&amp;', '&');

	const answer = { password: PASSWORD, scope: 'log:read log:add' };
	const allowed = await post(`/oauth/authorize${action}`, answer, fromPage());
	const back = new URL(allowed.headers.get('location')!);
	expect(back.origin + back.pathname).toBe(CHATGPT_CALLBACK);
	expect(back.searchParams.get('iss')).toBe(origin);

	// No client secret and no assertion, though ChatGPT's details name a way of signing one.
	const swapped = await post('/oauth/token', {
		grant_type: 'authorization_code',
		code: back.searchParams.get('code')!,
		client_id: CHATGPT,
		redirect_uri: CHATGPT_CALLBACK,
		code_verifier: verifier,
		resource: `${origin}/mcp`
	});
	expect(swapped.status).toBe(200);
	const tokens = await swapped.json();
	const first = tokens.access_token;
	expect(await callTool(first, 'read_day', {})).toContain('Nothing is logged for this day.');

	const estimate = { callId: 'call-0001', name: 'Zzyzx stew', calories: 300, meal: 'lunch' };
	expect(await callTool(first, 'log_estimate', estimate)).toContain('"result":"logged"');
	const today = await (await see('/')).text();
	expect(today).toContain('Zzyzx stew');
	expect(today).toContain('Added by AI');

	const list = await (await see('/settings/connections')).text();
	expect(list).toContain('aria-label="End ChatGPT, added ');
	// The test before this one connected Claude.
	const settings = await (await see('/settings')).text();
	expect(settings).toMatch(/Claude and ChatGPT|ChatGPT and Claude/);

	const refreshed = await post('/oauth/token', {
		grant_type: 'refresh_token',
		refresh_token: tokens.refresh_token,
		client_id: CHATGPT
	});
	expect(refreshed.status).toBe(200);
	const next = await refreshed.json();
	expect(next.access_token).not.toBe(first);
	expect(await callTool(next.access_token, 'read_day', {})).toContain('Zzyzx stew');

	const fetched = [...output.matchAll(/^Fetched (.*)$/gm)].map(([, address]) => address);
	expect(new Set(fetched.filter((address) => address !== CLAUDE))).toEqual(new Set([CHATGPT]));
});

test('Gemini can connect with no secret, read a day and refresh with the same token', async () => {
	const verifier = 'x'.repeat(43);
	const state = 'Ab1_-'.repeat(300);
	const query = new URLSearchParams({
		client_id: GEMINI,
		redirect_uri: GEMINI_CALLBACK,
		response_type: 'code',
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
		scope: 'log:read log:add log:manage',
		state,
		resource: `${origin}/mcp`
	});
	const page = await (await see(`/oauth/authorize?${query}`)).text();
	expect(page.replace(/<!--.*?-->/g, '')).toContain('Let Gemini use Macronaut?');
	const action = /action="(\?\/allow[^"]+)"/.exec(page)![1].replaceAll('&amp;', '&');

	const answer = { password: PASSWORD, scope: 'log:read' };
	const allowed = await post(`/oauth/authorize${action}`, answer, fromPage());
	const back = new URL(allowed.headers.get('location')!);
	expect(back.origin + back.pathname).toBe(GEMINI_CALLBACK);
	expect(back.searchParams.get('state')).toBe(state);

	const swapped = await post('/oauth/token', {
		grant_type: 'authorization_code',
		code: back.searchParams.get('code')!,
		client_id: GEMINI,
		redirect_uri: GEMINI_CALLBACK,
		code_verifier: verifier,
		resource: `${origin}/mcp`
	});
	expect(swapped.status).toBe(200);
	const tokens = await swapped.json();
	const day = { date: '2026-12-26' };
	const nothing = 'Nothing is logged for this day.';
	expect(await callTool(tokens.access_token, 'read_day', day)).toContain(nothing);

	const refreshed = await post('/oauth/token', {
		grant_type: 'refresh_token',
		refresh_token: tokens.refresh_token,
		client_id: GEMINI
	});
	const next = await refreshed.json();
	expect(next.refresh_token).toBe(tokens.refresh_token);
	expect(await callTool(next.access_token, 'read_day', day)).toContain(nothing);

	const list = await (await see('/settings/connections')).text();
	expect(list).toContain('aria-label="End Gemini, added ');
	expect(await (await see('/settings')).text()).toMatch(/Gemini, |Gemini and /);
});

test('an app off the list is refused, told who can connect, and never fetched', async () => {
	const query = new URLSearchParams({
		client_id: 'https://other.example/oauth/client.json',
		redirect_uri: 'https://other.example/callback',
		response_type: 'code'
	});

	const reply = await see(`/oauth/authorize?${query}`);

	expect(reply.status).toBe(400);
	// The page writes its apostrophes as they are or as entities.
	expect((await reply.text()).replaceAll('&#39;', "'")).toContain(
		"Only Claude's web, desktop and phone apps, ChatGPT and Gemini can connect."
	);
	expect(output).not.toContain('Fetched https://other.example');
});

test('a new key is sent once, with no-store, and opens only /mcp', async () => {
	const form = { name: 'Laptop', scope: 'log:read', password: PASSWORD };
	const page = '/settings/connections/new-key';
	const keyIn = async (reply: Response) => /macronaut_[\w-]{43}/.exec(await reply.text())?.[0];

	// Once as a plain form, and once as the page's script sends it.
	const plain = await post(`${page}?/makeKey`, form, { origin, accept: 'text/html' });
	const script = { origin, accept: 'application/json', 'x-sveltekit-action': 'true' };
	const scripted = await post(`${page}?/makeKey`, form, script);
	const made: string[] = [];
	for (const reply of [plain, scripted]) {
		expect(reply.status).toBe(200);
		expect(reply.headers.get('cache-control')).toBe('no-store');
		made.push((await keyIn(reply))!);
	}

	const reloaded = await see(page);
	expect(await keyIn(reloaded)).toBeUndefined();

	for (const key of made) {
		const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
		const send = (body: string, accept = 'application/json, text/event-stream') =>
			fetch(`${origin}/mcp`, { method: 'POST', headers: { ...headers, accept }, body });
		const tools = await send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }));
		expect(await tools.text()).toContain('read_day');

		// Requests that fail, one of them with the key where it shouldn't be.
		expect((await send(key)).status).toBe(400);
		expect((await send('{}', 'text/plain')).status).toBeGreaterThanOrEqual(400);
		const home = await fetch(origin, { headers, redirect: 'manual' });
		expect(home.headers.get('location')).toBe('/sign-in');
		expect(output).not.toContain(key);
	}
	expect(output).not.toMatch(/macronaut_[\w-]/);
});
