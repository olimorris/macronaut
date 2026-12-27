import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase, type Db } from '../db/index.ts';
import { connections, keys, sessions, signInLimits, users, weightCodes } from '../db/schema.ts';
import { createKey } from '../keys/keys.ts';
import { createWeightCode } from '../keys/weight-codes.ts';
import { startConnection } from '../oauth/connections.ts';
import { checkPassword, finishSignIn } from './sign-in.ts';
import { addAccount, Device, PASSWORD } from './testing.ts';

// Each test starts Node again, which can be slow on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let dir: string;
let path: string;
let db: Db;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'macronaut-'));
	path = join(dir, 'test.db');
	db = openDatabase(path);
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

/** Runs the command as someone would, from another folder, with the password as its input. */
function reset(login: string, password: string, databasePath = path) {
	const script = join(import.meta.dirname, '../../../../scripts/reset-password.ts');
	const { status, stdout, stderr } = spawnSync(process.execPath, [script, login], {
		cwd: dir,
		env: { ...process.env, DATABASE_PATH: databasePath },
		input: `${password}\n`,
		encoding: 'utf8'
	});
	return { status, stdout, stderr };
}

const NEW_PASSWORD = 'a new password, with spaces ';

/** Everything the command could change. */
const everything = () =>
	[users, sessions, connections, keys, weightCodes, signInLimits].map((table) =>
		db.select().from(table).all()
	);

/** Signs Ann and Ben in and gives each a connection, a key and a weight code, then has someone guess at Ann's account until it makes them wait. */
async function signInThenGuess() {
	const [ann, ben] = [await addAccount(db, 'Ann'), await addAccount(db, 'Ben')];
	const device = new Device();
	finishSignIn(db, device.cookies, ann);
	finishSignIn(db, new Device().cookies, ben);
	for (const { id: userId } of [ann, ben]) {
		startConnection(db, { userId, appId: 'app', appName: 'App', scope: 'log:read' });
		createKey(db, { userId, name: 'Laptop', scope: 'log:read' });
		createWeightCode(db, userId, 'Scale');
	}
	for (const login of ['ann', 'ann@example.com']) {
		for (let i = 0; i < 5; i++) {
			await checkPassword(db, new Device(`192.0.2.${i}`).event('/'), login, 'wrong');
			await checkPassword(db, device.event('/'), login, 'wrong');
		}
	}
	return { ann, ben, device };
}

test.each(['ANN', 'ann@example.com'])('resets the password of %s', async (login) => {
	const { ann, ben, device } = await signInThenGuess();

	const { status, stdout } = reset(login, NEW_PASSWORD);

	expect(status).toBe(0);
	expect(stdout).toMatch(/connection, key and weight code .* ended/);
	for (const table of [sessions, connections, keys, weightCodes]) {
		expect(db.select({ userId: table.userId }).from(table).all()).toEqual([{ userId: ben.id }]);
	}
	const check = (from: Device, name: string, password: string) =>
		checkPassword(db, from.event('/'), name, password);
	expect(await check(new Device(), 'ann', PASSWORD)).toEqual({ wrong: true });
	expect(await check(new Device(), 'ann', NEW_PASSWORD)).toMatchObject({ user: { id: ann.id } });
	expect(await check(new Device(), 'ann@example.com', NEW_PASSWORD)).toHaveProperty('user');
	expect(await check(device, 'ann', NEW_PASSWORD)).toHaveProperty('user');
	expect(await check(new Device(), 'ben', PASSWORD)).toHaveProperty('user');
});

test.each([
	['an unknown account', 'nobody', NEW_PASSWORD, 'nobody'],
	['a short password', 'ann', 'too short', '15 characters']
])('%s gives an error and changes nothing', async (_, login, password, message) => {
	await signInThenGuess();
	const before = everything();

	const { status, stderr } = reset(login, password);

	expect(status).toBe(1);
	expect(stderr).toContain(message);
	expect(everything()).toEqual(before);
});

test("a wrong database path gives an error and doesn't create a database", () => {
	const missing = join(dir, 'missing.db');

	expect(reset('ann', NEW_PASSWORD, missing)).toMatchObject({ status: 1 });
	expect(existsSync(missing)).toBe(false);
});
