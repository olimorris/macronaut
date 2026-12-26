import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { actions, load } from '../../../routes/(auth)/invite/+page.server.ts';
import Page from '../../../routes/(auth)/invite/+page.svelte';
import { signedInUser } from '../auth/sessions.ts';
import { addAccount, Device, openTestDatabase, PASSWORD, redirectOf } from '../auth/testing.ts';
import { invites, users } from '../db/schema.ts';
import { cancelInvite, createInvite } from './index.ts';

let db: ReturnType<typeof openTestDatabase>;

vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	db = openTestDatabase();
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

const after = (ms: number) => vi.setSystemTime(Date.now() + ms);
const people = () => db.select().from(users).all();
const pathFor = (token: string) => `/invite?token=${token}`;

/** Opens the link, and returns the page and its headers. */
function open(token: string, device = new Device()) {
	const headers: Record<string, string> = {};
	const setHeaders = (set: Record<string, string>) => Object.assign(headers, set);
	const data = load({ ...device.event(pathFor(token)), setHeaders } as never);
	const { body } = render(Page, { props: { data, form: null } as never });
	return { body, headers };
}

const account = { username: 'Ben', email: '', password: PASSWORD };

async function join(token: string, form: Partial<typeof account> = {}, device = new Device()) {
	let reply: { status: number; data: object } | undefined;
	const to = await redirectOf(async () => {
		const event = device.event(pathFor(token), { ...account, ...form });
		reply = (await actions.default(event as never)) as typeof reply;
	});
	return to ? { to } : { status: reply?.status, ...reply?.data };
}

test('joining creates a member and signs them in, and opening the link first uses nothing up', async () => {
	const { token } = createInvite(db);
	const device = new Device();

	expect(open(token).body).toContain('<form');
	expect(open(token).body).toContain('<form');
	expect(await join(token, {}, device)).toEqual({ to: '/' });

	expect(people()).toMatchObject([{ username: 'Ben', role: 'member' }]);
	expect(signedInUser(db, device.cookies)).toMatchObject({ username: 'Ben', role: 'member' });
});

test('two people sending the same link at once create one account', async () => {
	const { token } = createInvite(db);

	const replies = await Promise.all([join(token), join(token, { username: 'Cara' })]);

	expect(replies).toContainEqual({ to: '/' });
	expect(replies).toContainEqual({ status: 410, state: 'used' });
	expect(people()).toHaveLength(1);
});

test('a refused account can be corrected and sent again with the same link', async () => {
	await addAccount(db, 'Ann');
	const { token } = createInvite(db);

	expect(await join(token, { password: 'x'.repeat(14) })).toMatchObject({ status: 400 });
	expect(await join(token, { username: 'ann' })).toMatchObject({
		status: 400,
		problems: { username: 'That username is taken.' }
	});
	expect(await join(token)).toEqual({ to: '/' });
});

describe('a link that is', () => {
	test.each([
		['used', 'has already been used', (token: string) => join(token, { username: 'Cara' })],
		['expired', 'has expired', () => after(3 * DAY)],
		['cancelled', 'was cancelled', (_: string, id: number) => cancelInvite(db, id)]
	])('%s says so, and creates no account', async (state, words, stop) => {
		const { id, token } = createInvite(db);
		await stop(token, id);
		const before = people();

		const { body } = open(token);
		expect(body).toContain(words);
		expect(body).not.toContain('<form');
		// A name that's taken gets the same reply, so a dead link can't be used to look for names.
		for (const username of ['Ben', 'Cara']) {
			expect(await join(token, { username })).toEqual({ status: 410, state });
		}
		expect(people()).toEqual(before);
	});

	test.each(['', 'made-up'])(
		'unknown (%j) says it isn’t valid, and creates no account',
		async (token) => {
			createInvite(db);

			const { body } = open(token);
			expect(body).toContain("isn't valid");
			expect(body).not.toContain('<form');
			expect(await join(token)).toEqual({ status: 410, state: 'unknown' });
			expect(people()).toEqual([]);
		}
	);
});

test('a link works until just before 3 days are up', async () => {
	const { token } = createInvite(db);

	after(3 * DAY - 1);

	expect(await join(token)).toEqual({ to: '/' });
});

test('someone signed in is told so, and can’t use the link up', async () => {
	const { token } = createInvite(db);
	const device = new Device();
	const event = device.event(pathFor(token), account);
	event.locals.user = { id: 1, username: 'Ann', role: 'admin' };

	expect(await redirectOf(() => actions.default(event as never))).toBe('/');

	expect(people()).toEqual([]);
	expect(open(token).body).toContain('<form');
});

test('the token isn’t stored, and the page tells browsers not to pass its address on', () => {
	const { token } = createInvite(db);

	expect(JSON.stringify(db.select().from(invites).all())).not.toContain(token);
	expect(open(token).headers).toEqual({ 'Referrer-Policy': 'no-referrer' });
});
