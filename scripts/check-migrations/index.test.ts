import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { readMain } from './main.ts';
import { ROWS, SCHEMA } from './migrations.ts';
import {
	addMigration,
	advanceMain,
	commit,
	git,
	moveTo,
	read,
	REPO,
	root,
	schema,
	work,
	write
} from './testing.ts';

/** Runs the command itself in the test repo. */
function run(env: NodeJS.ProcessEnv = {}) {
	const { status, stdout, stderr } = spawnSync(
		process.execPath,
		[join(REPO, 'scripts/check-migrations/index.ts')],
		{
			cwd: root,
			encoding: 'utf8',
			env: { ...process.env, GITHUB_EVENT_NAME: '', GITHUB_BASE_REF: '', ...env }
		}
	);
	return { status, output: stdout + stderr };
}

describe('the command', { timeout: 30_000 }, () => {
	test('passes with no migration, and with a valid one', () => {
		expect(run()).toMatchObject({ status: 0 });

		addMigration('0001_nickname', 'ALTER TABLE people ADD nickname text;');
		const snapshot = JSON.parse(read('drizzle/meta/0000_snapshot.json'));
		const { columns } = snapshot.tables.people;
		columns.nickname = { ...columns.email, name: 'nickname' };
		const next = { ...snapshot, id: crypto.randomUUID(), prevId: snapshot.id };
		write('drizzle/meta/0001_snapshot.json', JSON.stringify(next));
		write(SCHEMA, schema(", nickname: text('nickname')"));
		write(`${ROWS}/0001_nickname.sql`, "UPDATE people SET nickname = 'Annie' WHERE id = 1;");
		expect(run()).toMatchObject({ status: 0 });
	});

	test('fails, reports every check that failed, and leaves the working tree as it was', () => {
		write(SCHEMA, schema(", nickname: text('nickname')"));
		write('drizzle/0000_start.sql', `${read('drizzle/0000_start.sql')}\n`);
		const before = git('status', '--porcelain') + git('diff');

		const { status, output } = run();

		expect(status).toBe(1);
		expect(output).toContain('✗ History: drizzle/0000_start.sql');
		expect(output).toContain('✗ Schema');
		expect(output).toContain('✓ Upgrade');
		expect(git('status', '--porcelain') + git('diff')).toBe(before);
	});

	test("fails and says how to fetch main when main isn't there", () => {
		git('update-ref', '-d', 'refs/remotes/origin/main');

		const { status, output } = run();

		expect(status).toBe(1);
		expect(output).toContain('git fetch origin +main:refs/remotes/origin/main');
		expect(output).not.toContain('✓');
	});
});

describe('which main it compares with', () => {
	const pullRequest = { GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'main' };

	test('on a pull request, the commit it was merged with, even if main has moved on', () => {
		const mergedWith = git('rev-parse', 'main').trim();
		write('note.txt', 'From the branch');
		commit();
		git('checkout', '--quiet', '--detach', 'main');
		git('merge', '--quiet', '--no-ff', '--no-gpg-sign', '-m', 'Merge', 'branch');
		git('update-ref', 'refs/remotes/origin/main', 'branch');

		expect(readMain(root, pullRequest).commit).toBe(mergedWith);
	});

	test("on a pull request, fails if HEAD isn't a merge", () => {
		write('note.txt', 'From the branch');
		commit();

		expect(() => readMain(root, pullRequest)).toThrow('fetch-depth: 0');
	});

	test('in a shallow clone without the shared commit, says to fetch the history', () => {
		write('note.txt', 'From the branch');
		commit();
		advanceMain(() => write('other.txt', 'From main'));
		const clone = join(work, 'shallow');
		git('clone', '--quiet', '--depth=1', '--no-single-branch', `file://${root}`, clone);
		moveTo(clone);
		git('checkout', '--quiet', 'branch');

		expect(() => readMain(root, {})).toThrow('git fetch --unshallow origin');
	});
});
