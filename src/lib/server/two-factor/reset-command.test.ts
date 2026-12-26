import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { finishSignIn } from '../auth/sign-in.ts';
import { addAccount, Device } from '../auth/testing.ts';
import { openDatabase, type Db } from '../db/index.ts';
import { authenticators, recoveryCodes, sessions } from '../db/schema.ts';
import { startSetup } from './manage.ts';
import { hasTwoFactor, replaceRecoveryCodes } from './store.ts';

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

/** Runs the command as someone would, from another folder. */
function run(login: string) {
	const script = join(import.meta.dirname, '../../../../scripts/turn-off-2fa.ts');
	const { status, stderr } = spawnSync(process.execPath, [script, login], {
		cwd: dir,
		env: { ...process.env, DATABASE_PATH: path },
		encoding: 'utf8'
	});
	return { status, stderr };
}

/** Adds someone who is signed in and has 2FA on. */
async function addPerson(name: string) {
	const user = await addAccount(db, name);
	finishSignIn(db, new Device().cookies, user);
	startSetup(db, user.id);
	db.update(authenticators).set({ enabledAt: new Date() }).run();
	replaceRecoveryCodes(db, user.id);
	return user;
}

const everything = () =>
	[authenticators, recoveryCodes, sessions].map((table) => db.select().from(table).all());

test.each(['ANN', 'ann@example.com'])('turns 2FA off for %s and nobody else', async (login) => {
	const ben = await addPerson('Ben');
	const [bensApp, bensCodes] = everything();
	const ann = await addPerson('Ann');

	expect(run(login)).toEqual({ status: 0, stderr: '' });

	expect(hasTwoFactor(db, ann.id)).toBe(false);
	expect(hasTwoFactor(db, ben.id)).toBe(true);
	const [apps, codes, signedIn] = everything();
	expect(apps).toMatchObject([{ userId: ben.id, key: (bensApp[0] as { key: string }).key }]);
	expect(codes).toEqual(bensCodes);
	expect(signedIn).toHaveLength(2);
	expect(finishSignIn(db, new Device().cookies, ann)).toEqual({ needsCode: false });
});

test('an unknown account gives an error and changes nothing', async () => {
	await addPerson('Ann');
	const before = everything();

	const { status, stderr } = run('nobody');

	expect(status).toBe(1);
	expect(stderr).toContain('nobody');
	expect(everything()).toEqual(before);
});
