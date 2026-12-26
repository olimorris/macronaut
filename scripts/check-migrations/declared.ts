import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECLARED, type Entry } from './migrations.ts';

/** Existing data that a migration is meant to change or remove. ADR 0002 explains each part. */
export interface DeclaredChange {
	migration: string;
	table: string;
	/** Only these columns. Without it, the rows can change in any way, or go. */
	columns?: string[];
	/** An SQL condition on the table as it was before the migration, or `all`. Every row if left out. */
	rows?: string;
	why: string;
}

const KEYS = ['migration', 'table', 'columns', 'rows', 'why'];

export function readDeclared(root: string, journal: Entry[]) {
	const path = join(root, DECLARED);
	if (!existsSync(path))
		throw new Error(`${DECLARED} is missing. Put it back, or create it as [].`);
	let list: unknown;
	try {
		list = JSON.parse(readFileSync(path, 'utf8'));
	} catch (error) {
		throw new Error(`${DECLARED} isn't valid JSON. Fix it: ${(error as Error).message}`, {
			cause: error
		});
	}
	if (!Array.isArray(list)) throw new Error(`${DECLARED} has to be a list. Fix it.`);

	const failures: string[] = [];
	const changes = list.filter((change): change is DeclaredChange => {
		const problem = problemWith(change, journal);
		if (problem) failures.push(`${DECLARED}: ${problem} Fix this one: ${JSON.stringify(change)}`);
		return !problem;
	});
	return { changes, failures };
}

function problemWith(change: unknown, journal: Entry[]): string | undefined {
	if (typeof change !== 'object' || change === null) return 'each change has to be an object.';
	const { migration, table, columns, rows, why, ...rest } = change as Record<string, unknown>;
	const isText = (value: unknown) => typeof value === 'string' && value.trim() !== '';

	const [unknown] = Object.keys(rest);
	if (unknown) return `"${unknown}" isn't one of ${KEYS.join(', ')}.`;
	if (![migration, table, why].every(isText)) return 'it needs a migration, a table and a why.';
	if (columns === undefined && rows === undefined) return 'it needs columns, rows or both.';
	if (
		columns !== undefined &&
		!(Array.isArray(columns) && columns.length && columns.every(isText))
	) {
		return 'columns has to be a list of column names.';
	}
	if (rows !== undefined && !isText(rows)) return 'rows has to be "all" or an SQL condition.';
	if (!journal.some(({ tag }) => tag === migration)) {
		return `there's no migration called ${migration}. If you generated it again, use its new name.`;
	}
}
