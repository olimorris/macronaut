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
const PASSWORD = 'correct horse battery';

let folder: string;
let server: ChildProcess;
let origin: string;
let output = '';

/** Stands in for claude.ai, and stops the app if it tries to reach anything else. */
const standIn = `
globalThis.fetch = async (address) => {
	if (String(address) !== '${CLAUDE}') process.exit(1);
	return Response.json({
		client_id: '${CLAUDE}',
		client_name: 'Claude',
		client_uri: 'https://claude.ai',
		redirect_uris: ['${CALLBACK}'],
		grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
		response_types: ['code'],
		token_endpoint_auth_method: 'none'
	});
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

/** Sends a form. Node's `fetch` adds no `Origin`, just as an app's server doesn't. */
async function post(path: string, form: Record<string, string>, headers = {}) {
	const reply = await fetch(origin + path, {
		method: 'POST',
		body: new URLSearchParams(form),
		redirect: 'manual',
		headers: { cookie: [...cookies].map((pair) => pair.join('=')).join('; '), ...headers }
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

test('Claude can connect and read a day', async () => {
	const code = /^ {4}([0-9A-Z-]+)$/m.exec(output)![1];
	const fromPage = { origin, accept: 'text/html' };
	const account = { code, username: 'Ann', email: '', password: PASSWORD };
	expect((await post('/setup', account, fromPage)).status).toBe(303);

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
	const cookie = [...cookies].map((pair) => pair.join('=')).join('; ');
	const page = await fetch(`${origin}/oauth/authorize?${query}`, { headers: { cookie } });
	expect(page.headers.get('x-frame-options')).toBe('DENY');
	const action = /action="(\?\/allow[^"]+)"/.exec(await page.text())![1].replaceAll('&amp;', '&');

	const mistaken = await post(`/oauth/authorize${action}`, { password: 'wrong' }, fromPage);
	expect(mistaken.status).toBe(400);
	const again = await mistaken.text();
	expect(again).toContain("That isn't your password.");
	expect(again).toContain(`action="${action.replaceAll('&', '&amp;')}"`);

	const allowed = await post(`/oauth/authorize${action}`, { password: PASSWORD }, fromPage);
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
	const day = await fetch(`${origin}/mcp`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${access_token}`,
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': '2025-11-25'
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name: 'read_day', arguments: { date: '2026-12-26' } }
		})
	});

	expect(await day.text()).toContain('Nothing is logged for this day.');
	expect(output).not.toContain(access_token);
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

	const cookie = [...cookies].map((pair) => pair.join('=')).join('; ');
	const reloaded = await fetch(origin + page, { headers: { cookie } });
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
