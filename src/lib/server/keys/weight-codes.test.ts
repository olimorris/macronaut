import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { changeUsername } from '../auth/accounts.ts';
import { sha256 } from '../auth/tokens.ts';
import { openDatabase } from '../db/index.ts';
import { openWithWeightCode } from './weight-codes.ts';

let dir: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'macronaut-codes-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('a code from before codes kept a username accepts the one its owner had at the upgrade', () => {
	// A migrations folder that stops before the one that adds it.
	const migrations = join(dir, 'drizzle');
	cpSync('drizzle', migrations, { recursive: true });
	const journal = join(migrations, 'meta/_journal.json');
	const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
	const earlier = entries.slice(
		0,
		entries.findIndex((entry: { tag: string }) => entry.tag === '0017_add_weight_code_username')
	);
	writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
	const path = join(dir, 'test.db');
	const before = openDatabase(path, migrations).$client;
	before.exec(`
		INSERT INTO users (id, username, username_key, role, password_hash, created_at)
			VALUES (1, 'Ann', 'ann', 'member', '', 0), (2, 'Ben', 'ben', 'member', '', 0);
		INSERT INTO weight_codes (id, user_id, name, token_hash, created_at)
			VALUES ('a', 1, 'Scale', '${sha256('anns')}', 0), ('b', 2, 'Scale', '${sha256('bens')}', 0);
	`);
	before.close();

	const db = openDatabase(path);
	changeUsername(db, 1, 'Cara');
	changeUsername(db, 2, 'Dan');
	const opened = [
		openWithWeightCode(db, 'Ann', 'anns'),
		openWithWeightCode(db, 'Ben', 'bens'),
		openWithWeightCode(db, 'Ben', 'anns')
	];
	db.$client.close();

	expect(opened).toEqual([1, 2, undefined]);
});
