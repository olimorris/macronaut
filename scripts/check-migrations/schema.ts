import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MIGRATIONS, SCHEMA } from './migrations.ts';

const DRIZZLE_KIT = join(import.meta.dirname, '../../node_modules/drizzle-kit/bin.cjs');
const FIX = 'Run `bun run db:generate` and commit what it adds to drizzle/.';

interface Snapshot {
	tables: Record<string, { columns: Record<string, unknown> }>;
}

/**
 * Has drizzle-kit generate a migration into a copy of `drizzle/`. It has nothing to generate when
 * the migrations cover all of `schema.ts`.
 */
export function checkSchema(root: string): string[] {
	const work = mkdtempSync(join(tmpdir(), 'check-schema-'));
	try {
		const copy = join(work, MIGRATIONS);
		cpSync(join(root, MIGRATIONS), copy, { recursive: true });
		const had = new Set(readdirSync(copy));

		const output = generate(root, work, MIGRATIONS);
		const added = readdirSync(copy).filter((name) => name.endsWith('.sql') && !had.has(name));
		if (added.length > 0) {
			const sql = added.map((name) => readFileSync(join(copy, name), 'utf8')).join('\n');
			return [`${SCHEMA} has changes that no migration covers. ${FIX} It would add:\n${sql}`];
		}
		// drizzle-kit exits with 0 even when it fails, so only its own words show that all is well.
		if (output.includes('No schema changes')) return [];
		if (output.includes('Interactive prompts require a TTY')) {
			return [
				`${SCHEMA} has changes that no migration covers: ${differences(root, work)}. ${FIX} It will ask whether you renamed something, so run it in a terminal.`
			];
		}
		return [
			`drizzle-kit couldn't compare ${SCHEMA} with drizzle/meta/. Fix what it reports, then run this again:\n${output.trim()}`
		];
	} finally {
		rmSync(work, { recursive: true });
	}
}

/** `out` is a folder in `work`, because drizzle-kit reads an absolute path as a relative one. */
function generate(root: string, work: string, out: string) {
	const { stdout, stderr, error } = spawnSync(
		process.execPath,
		[
			DRIZZLE_KIT,
			'generate',
			'--dialect=sqlite',
			`--schema=${resolve(root, SCHEMA)}`,
			`--out=${out}`
		],
		// With no terminal to ask a question in, drizzle-kit stops.
		{ cwd: work, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 60_000 }
	);
	return `${stdout ?? ''}${stderr ?? ''}${error ? `\n${error.message}` : ''}`;
}

/** The tables and columns on one side only. drizzle-kit doesn't name them when it has a question. */
function differences(root: string, work: string) {
	generate(root, work, 'fresh');
	const now = names(join(work, 'fresh/meta/0000_snapshot.json'));
	// The newest there is, which is what drizzle-kit uses. A migration written by hand may have none.
	const meta = join(root, MIGRATIONS, 'meta');
	const snapshots = readdirSync(meta).filter((name) => name.endsWith('_snapshot.json'));
	const before = names(join(meta, snapshots.sort().at(-1)!));
	return [
		...[...now].filter((name) => !before.has(name)).map((name) => `${name} is new`),
		...[...before].filter((name) => !now.has(name)).map((name) => `${name} is gone`)
	].join(', ');
}

function names(path: string) {
	const { tables }: Snapshot = JSON.parse(readFileSync(path, 'utf8'));
	return new Set(
		Object.entries(tables).flatMap(([table, { columns }]) => [
			table,
			...Object.keys(columns).map((column) => `${table}.${column}`)
		])
	);
}
