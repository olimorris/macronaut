import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import { changeUsername, type User } from '#lib/server/auth/accounts.ts';
import { removePerson } from '#lib/server/auth/people.ts';
import { resetPassword } from '#lib/server/auth/reset.ts';
import { checkPassword, finishSignIn } from '#lib/server/auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD } from '#lib/server/auth/testing.ts';
import { users, weightCodes, weights } from '#lib/server/db/schema.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import {
	createWeightCode,
	endOwnWeightCode,
	listWeightCodes
} from '#lib/server/keys/weight-codes.ts';
import { appFetch, ORIGIN } from '#lib/server/oauth/testing.ts';
import { POST } from './+server.ts';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;
let ben: User;
let code: string;
let logs: ReturnType<typeof vi.spyOn>[];

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
	ben = await addAccount(db, 'Ben');
	code = createWeightCode(db, ann.id, 'Scale').token;
	logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
		vi.spyOn(console, level).mockImplementation(() => {})
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	db.$client.close();
});

const READING = {
	username: 'ann',
	weight: '70',
	unit: 'kg',
	time: '2020-07-08T04:17:06+05:00'
};

interface Sent {
	/** Null leaves the header out. */
	code?: string | null;
	device?: Device;
	/** The body as it's sent, in place of a reading. */
	raw?: string;
}

/** Sends a reading through the hook. `changes` replaces parts of a good one. */
async function send(
	changes: Record<string, unknown> = {},
	{ code: sent = code, device = new Device(), raw }: Sent = {}
) {
	const request = new Request('http://localhost/api/weight', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(sent !== null && { authorization: `Bearer ${sent}` })
		},
		body: raw ?? JSON.stringify({ ...READING, ...changes })
	});
	const response = await handle({
		event: { ...device.event('/api/weight'), request } as never,
		resolve: (event) => POST(event as never) as Promise<Response>
	});
	return { status: response.status, body: await response.text(), headers: response.headers };
}

const saved = () => db.select().from(weights).all();

const setTimeZone = (timeZone: string) => db.update(users).set({ timeZone }).run();

test('a reading is saved to its owner as sent by a device, whatever the case of the username', async () => {
	expect(await send({ username: 'ANN' })).toMatchObject({ status: 200, body: '{"saved":true}' });

	expect(saved()).toMatchObject([
		{ userId: ann.id, kg: 70, day: '2020-07-07', time: '23:17', source: 'device' }
	]);
});

test('extra fields are ignored', async () => {
	const extra = { FatMass: '12', source: 'typed', userId: ben.id, day: '2001-01-01' };

	expect((await send(extra)).status).toBe(200);

	expect(saved()).toMatchObject([{ userId: ann.id, day: '2020-07-07', source: 'device' }]);
});

describe('who can send', () => {
	const WRONG = '{"message":"The username or weight code is wrong."}';

	test.each<[string, () => [Record<string, unknown>, Sent?]]>([
		['no username', () => [{ username: undefined }]],
		['a username that is not text', () => [{ username: ['ann'] }]],
		['an unknown username', () => [{ username: 'nobody' }]],
		['an email', () => [{ username: 'ann@example.com' }]],
		["someone else's username", () => [{ username: 'ben' }]],
		['a body that is not an object', () => [{}, { raw: 'null' }]],
		['no code', () => [{}, { code: null }]],
		['a wrong code', () => [{}, { code: 'macronaut_weight_wrong' }]],
		["someone else's code", () => [{}, { code: createWeightCode(db, ben.id, 'Scale').token }]],
		[
			'a key for /mcp',
			() => [
				{},
				{ code: createKey(db, { userId: ann.id, name: 'x', scope: 'log:read log:add' }).token }
			]
		],
		[
			'an ended code',
			() => {
				endOwnWeightCode(db, ann.id, listWeightCodes(db, ann.id)[0].id);
				return [{}];
			}
		],
		[
			'a session and no code',
			() => {
				const device = new Device();
				finishSignIn(db, device.cookies, ann);
				return [{}, { code: null, device }];
			}
		]
	])('%s gets the same refusal, and saves nothing', async (_, given) => {
		const { status, body } = await send(...given());

		expect({ status, body }).toEqual({ status: 401, body: WRONG });
		expect(saved()).toEqual([]);
	});

	test('after renames, a code accepts the name it was made with and the current one only', async () => {
		const statuses = (names: string[]) =>
			Promise.all(names.map(async (username) => (await send({ username })).status));
		changeUsername(db, ann.id, 'Beth');
		expect(await statuses(['ANN', 'BETH', 'ann@example.com', 'ben'])).toEqual([200, 200, 401, 401]);

		changeUsername(db, ann.id, 'Cara');
		// Someone else can have the old name, and the code is still only its owner's.
		changeUsername(db, ben.id, 'Ann');

		expect(await statuses(['ANN', 'CARA', 'beth', 'ann@example.com'])).toEqual([
			...[200, 200, 401, 401]
		]);
		expect(await send({ username: 'beth' })).toMatchObject({ status: 401, body: WRONG });
		expect(saved()).toMatchObject([{ userId: ann.id }]);
	});

	test('a weight code opens neither /mcp nor any page or other API route', async () => {
		const headers = { authorization: `Bearer ${code}`, 'content-type': 'application/json' };
		const mcp = () => appFetch(`${ORIGIN}/mcp`, { method: 'POST', headers });

		expect((await mcp()).status).toBe(401);
		vi.stubEnv('ORIGIN', ORIGIN);
		expect((await mcp()).status).toBe(401);
		expect((await appFetch(`${ORIGIN}/api/days`, { headers })).status).toBe(401);
		await expect(appFetch(`${ORIGIN}/weight`, { headers })).rejects.toMatchObject({
			location: '/sign-in'
		});
	});
});

describe('wrong attempts', () => {
	const home = () => new Device('192.0.2.1');
	const guess = async (times: number) => {
		for (let i = 0; i < times; i++) await send({}, { code: 'wrong', device: home() });
	};

	test('20 from one address start a wait there, and nowhere else', async () => {
		await guess(19);
		expect((await send({ weight: 70 }, { device: home() })).status).toBe(200);
		await guess(1);

		const blocked = await send({ weight: 71 }, { device: home() });
		expect(blocked.status).toBe(429);
		expect(blocked.headers.get('retry-after')).toBe('30');
		expect(saved()).toHaveLength(1);
		expect((await send({ weight: 72 }, { device: new Device('192.0.2.2') })).status).toBe(200);

		vi.setSystemTime(Date.now() + 30_000);
		expect((await send({ weight: 71 }, { device: home() })).status).toBe(200);
	});

	test('never make anyone wait to sign in, and wrong passwords never block a weight', async () => {
		const signIn = (login: string, password: string) =>
			checkPassword(db, home().event('/'), login, password);
		await guess(25);
		expect(await signIn('ann', PASSWORD)).toHaveProperty('user');

		vi.setSystemTime(Date.now() + 60 * 60_000);
		for (let i = 0; i < 25; i++) await signIn(`made-up-${i}`, 'wrong');
		expect(await signIn('ann', PASSWORD)).toHaveProperty('wait');
		expect((await send({}, { device: home() })).status).toBe(200);
	});

	test('are forgotten 24 hours after the last one, even with right codes in between', async () => {
		const HOUR = 60 * 60_000;
		const right = async () => (await send({}, { device: home() })).status;
		await guess(19);
		for (let i = 0; i < 2; i++) {
			vi.setSystemTime(Date.now() + 8 * HOUR);
			expect(await right()).toBe(200);
		}
		vi.setSystemTime(Date.now() + 8 * HOUR);

		await guess(19);

		expect(await right()).toBe(200);
	});

	test("a right code doesn't count, even when its weight or body is refused", async () => {
		for (let i = 0; i < 25; i++) {
			expect((await send({ weight: 1 }, { device: home() })).status).toBe(400);
			expect((await send({}, { raw: '{', device: home() })).status).toBe(400);
		}
		expect((await send({}, { device: home() })).status).toBe(200);
	});
});

describe('the weight', () => {
	test.each([
		[70.5, 'kg', 70.5],
		['70.5', 'KG', 70.5],
		[20, 'kg', 20],
		[500, 'kg', 500],
		['100', 'lb', 45.359237],
		[100, 'LBS', 45.359237],
		['100', 'Pounds', 45.359237]
	])('%j %s is saved as %d kg', async (weight, unit, kg) => {
		expect((await send({ weight, unit })).status).toBe(200);
		expect(saved()[0].kg).toBeCloseTo(kg, 9);
	});

	test.each([
		['weight', { weight: 'heavy' }],
		['weight', { weight: '' }],
		['weight', { weight: null }],
		['weight', { weight: [70] }],
		['weight', { weight: '70,5' }],
		['weight', { weight: 19.9 }],
		['weight', { weight: 500.1 }],
		// In range only if the unit is missed.
		['weight', { weight: 40, unit: 'lb' }],
		['unit', { unit: 'st' }],
		['unit', { unit: '' }],
		['unit', { unit: undefined }],
		// A name that every JavaScript object has.
		['unit', { unit: 'constructor' }]
	])('says the %s is wrong with %j, and saves nothing', async (field, changes) => {
		const { status, body } = await send(changes);

		expect(status).toBe(400);
		expect(JSON.parse(body).message).toMatch(new RegExp(`^${field} `));
		expect(saved()).toEqual([]);
	});
});

describe('the time', () => {
	test.each([
		// An offset or Z is changed to New York's time, which is 4 hours behind in July and 5 in January.
		['2020-07-08T04:17:06+05:00', '2020-07-07', '19:17'],
		['2020-07-08T04:17:06Z', '2020-07-08', '00:17'],
		['2020-01-08T04:17:06.123Z', '2020-01-07', '23:17'],
		['2020-07-07T20:17-0400', '2020-07-07', '20:17'],
		// The rest are kept as written.
		['2020-07-08T04:17:06', '2020-07-08', '04:17'],
		['July 8, 2020 at 04:17AM', '2020-07-08', '04:17'],
		['December 31, 2020 at 12:05AM', '2020-12-31', '00:05'],
		['May 1, 2020 at 12:05PM', '2020-05-01', '12:05'],
		['May 1, 2020 at 11:59PM', '2020-05-01', '23:59']
	])('%s is saved as %s at %s', async (time, day, saves) => {
		setTimeZone('America/New_York');

		expect((await send({ time })).status).toBe(200);

		expect(saved()).toMatchObject([{ day, time: saves }]);
	});

	test.each([
		undefined,
		'',
		1594163826,
		'yesterday',
		'2020-07-08',
		'2020-02-30T04:17:06Z',
		'2020-07-08T24:00:00',
		'2020-07-08T04:17:60Z',
		'2020-07-08T04:17:06+05:99',
		'9999-12-31T23:59:59-05:00',
		'February 30, 2020 at 04:17AM',
		'Smarch 8, 2020 at 04:17AM',
		'July 8, 2020 at 13:17PM',
		'July 8, 2020 at 00:17AM',
		'July 8, 2020 at 04:60AM'
	])('%j is refused', async (time) => {
		const { status, body } = await send({ time });

		expect(status).toBe(400);
		expect(JSON.parse(body).message).toMatch(/^time /);
		expect(saved()).toEqual([]);
	});
});

describe('a repeated reading', () => {
	test('is saved once, one after the other or at once', async () => {
		const replies = await Promise.all([send(), send()]);
		// The same moment and weight, written another way.
		replies.push(await send({ weight: 70.0, time: '2020-07-07T23:17:06Z' }));

		expect(replies.map(({ status, body }) => [status, body])).toEqual(
			Array(3).fill([200, '{"saved":true}'])
		);
		expect(saved()).toHaveLength(1);
	});

	test("is still a repeat after the person's time zone has changed", async () => {
		await send();
		setTimeZone('America/New_York');
		await send();

		expect(saved()).toHaveLength(1);
	});

	test('is told apart from one at another time, with another weight, or from someone else', async () => {
		const bens = createWeightCode(db, ben.id, 'Scale').token;
		await send();
		await send({ time: '2020-07-08T04:17:36+05:00' });
		await send({ weight: 71 });
		await send({ username: 'ben' }, { code: bens });

		expect(saved()).toHaveLength(4);
	});
});

test('a password reset ends all of the person’s weight codes, and nobody else’s', async () => {
	const bens = createWeightCode(db, ben.id, 'Scale');
	createWeightCode(db, ann.id, 'Second');

	await resetPassword(db, ann, `${PASSWORD} again`);

	expect((await send()).status).toBe(401);
	expect(db.select().from(weightCodes).all()).toMatchObject([{ id: bens.id }]);
});

test('removing an account deletes its weight codes, and nobody else’s', () => {
	const bens = createWeightCode(db, ben.id, 'Scale');

	removePerson(db, ben.id, ann.id);

	expect(db.select().from(weightCodes).all()).toMatchObject([{ id: bens.id }]);
});

test('the database has only the hash, and the code is never logged', async () => {
	await send();
	// The code where someone might put it by mistake.
	await send({ username: code });
	await send({ unit: code, time: code });
	await send({}, { raw: code });
	db.$client.exec('ALTER TABLE weights RENAME TO gone');
	const error = await send().catch((error) => error);

	expect(JSON.stringify(db.$client.prepare('SELECT * FROM weight_codes').all())).not.toContain(
		code
	);
	expect(JSON.stringify(logs.map((log) => log.mock.calls))).not.toContain(code);
	// SvelteKit logs an error that a route throws.
	expect(error).toBeInstanceOf(Error);
	expect(`${error.stack} ${error.cause}`).not.toContain(code);
});
