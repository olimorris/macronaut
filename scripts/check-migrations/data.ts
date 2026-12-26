import Database from 'better-sqlite3';
import type { DeclaredChange } from './declared.ts';
import { DECLARED, sqlFile } from './migrations.ts';

interface Row {
	/** Each value by column, in a form that can be compared. */
	values: Map<string, string>;
	/** The declared changes that cover this row. */
	declared: DeclaredChange[];
}

interface Table {
	columns: string[];
	primaryKey: string[];
	rows: Row[];
}

export type Data = Map<string, Table>;

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

function withDatabase<T>(path: string, use: (client: Database.Database) => T): T {
	const client = new Database(path, { readonly: true });
	try {
		return use(client);
	} finally {
		client.close();
	}
}

function tableNames(client: Database.Database) {
	return client
		.prepare(
			`SELECT name FROM sqlite_master WHERE type = 'table'
				AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name <> '__drizzle_migrations' ORDER BY name`
		)
		.pluck()
		.all() as string[];
}

function columnNames(client: Database.Database, table: string) {
	const columns = client.prepare(`SELECT * FROM ${quote(table)}`).columns();
	return columns.map(({ name }) => name);
}

/** Reads every row. `declared` is what the next migration is meant to change. */
export function readData(path: string, declared: DeclaredChange[] = []): Data {
	return withDatabase(path, (client) => {
		const data: Data = new Map();
		for (const name of tableNames(client)) {
			const columns = columnNames(client, name);
			const changes = declared.filter(({ table }) => table === name);
			const conditions = changes.map(({ rows = 'all' }) =>
				rows === 'all' ? ', 1' : `, (${rows})`
			);
			const primaryKey = client
				.prepare('SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk')
				.pluck()
				.all(name) as string[];

			let found: unknown[][];
			try {
				found = client
					.prepare(`SELECT *${conditions.join('')} FROM ${quote(name)}`)
					.raw()
					.safeIntegers()
					.all() as unknown[][];
			} catch (cause) {
				throw new Error(
					`${DECLARED}: a condition in "rows" for the table ${name} doesn't work. Fix it: ${(cause as Error).message}`,
					{ cause }
				);
			}
			const rows = found.map((row) => ({
				values: new Map(columns.map((column, index) => [column, comparable(row[index])])),
				declared: changes.filter((_, index) => Number(row[columns.length + index]) !== 0)
			}));
			data.set(name, { columns, primaryKey, rows });
		}
		return data;
	});
}

/** The same for 1 and 1.0, which the app can't tell apart, and different for 1 and '1'. */
function comparable(value: unknown): string {
	if (value === null) return 'null';
	if (Buffer.isBuffer(value)) return `x'${value.toString('hex')}'`;
	return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

/** Tables with no rows, and columns with no value in any row. */
export function findEmpty(path: string): string[] {
	return withDatabase(path, (client) =>
		tableNames(client).flatMap((table) => {
			const columns = columnNames(client, table);
			const counts = columns.map((column) => `count(${quote(column)})`).join(', ');
			const [total, ...filled] = client
				.prepare(`SELECT count(*), ${counts} FROM ${quote(table)}`)
				.raw()
				.get() as number[];
			if (total === 0) return [table];
			return columns.filter((_, index) => filled[index] === 0).map((name) => `${table}.${name}`);
		})
	);
}

/** Which tables have rows pointing at a row that doesn't exist. */
export function findBrokenLinks(path: string): string[] {
	return withDatabase(path, (client) => {
		const broken = client.pragma('foreign_key_check') as { table: string; parent: string }[];
		return [...new Set(broken.map(({ table, parent }) => `${table} to ${parent}`))];
	});
}

/** Declared changes that name a table or column the database doesn't have. */
export function findUnknownNames(before: Data, declared: DeclaredChange[]): string[] {
	return declared.flatMap(({ migration, table, columns = [] }) => {
		const known = before.get(table)?.columns;
		const unknown = known
			? columns.filter((column) => !known.includes(column)).map((column) => `${table}.${column}`)
			: [table];
		return unknown.map(
			(name) =>
				`${DECLARED}: ${name} doesn't exist before ${migration} runs. Use the name it has before the migration, or remove it.`
		);
	});
}

/** What a migration lost or changed without declaring it. New tables, columns and rows are fine. */
export function compareData(
	before: Data,
	after: Data,
	migration: string,
	declared: DeclaredChange[]
): string[] {
	const failures: string[] = [];
	const fail = (what: string, change: Partial<DeclaredChange>) => {
		const example = JSON.stringify({ migration, ...change, why: '...' });
		failures.push(
			`${sqlFile(migration)}: ${what} Change the migration so that existing data is kept. If this is what it's for, say so in ${DECLARED}: ${example}`
		);
	};

	for (const [table, had] of before) {
		const has = after.get(table);
		const canGo = (row: Row) => row.declared.some(({ columns }) => !columns);
		if (!has) {
			const lost = had.rows.filter((row) => !canGo(row)).length;
			if (lost > 0) {
				fail(`the table ${table} is gone, and it had ${count(lost)}.`, { table, rows: 'all' });
			}
			continue;
		}

		const meantToChange = new Set(
			declared.flatMap((change) => (change.table === table && change.columns) || [])
		);
		const steady = had.columns.filter(
			(column) => has.columns.includes(column) && !meantToChange.has(column)
		);
		// Rows are matched by primary key, or by everything that should be the same without one.
		const hasSteadyKey =
			had.primaryKey.length > 0 && had.primaryKey.every((column) => steady.includes(column));
		const key = hasSteadyKey ? had.primaryKey : steady;
		const keyOf = (row: Row) => JSON.stringify(key.map((column) => row.values.get(column)));
		const hadByKey = Map.groupBy(had.rows, keyOf);
		const hasByKey = Map.groupBy(has.rows, keyOf);

		const changedColumns = (row: Row, now: Row) =>
			had.columns.filter(
				(column) =>
					row.values.get(column) !== (now.values.get(column) ?? 'null') &&
					!row.declared.some(({ columns }) => !columns || columns.includes(column))
			);

		const lost: Row[] = [];
		const changed = new Map<string, { row: Row; now: Row }[]>();
		for (const [sameKey, rows] of hadByKey) {
			// Rows that can go are paired last, so that they don't take the place of one that can't.
			const inOrder = [...rows.filter((row) => !canGo(row)), ...rows.filter(canGo)];
			const pairs = pairUp(
				inOrder,
				hasByKey.get(sameKey) ?? [],
				(row, now) => changedColumns(row, now).length === 0
			);
			for (const [row, now] of pairs) {
				if (!now) {
					if (!canGo(row)) lost.push(row);
					continue;
				}
				for (const column of changedColumns(row, now)) {
					changed.set(column, [...(changed.get(column) ?? []), { row, now }]);
				}
			}
		}

		const label = (row: Row) =>
			(had.primaryKey.length > 0 ? had.primaryKey : had.columns)
				.map((column) => `${column} = ${row.values.get(column)}`)
				.join(', ');
		if (lost.length > 0) {
			const how = hasSteadyKey ? 'lost' : 'lost or changed';
			fail(`${table} has ${count(lost.length)} ${how}, such as the one with ${label(lost[0])}.`, {
				table,
				rows: 'an SQL condition that matches them'
			});
		}
		for (const [column, [first, ...others]] of changed) {
			const rows = count(others.length + 1);
			fail(
				has.columns.includes(column)
					? `${table}.${column} changed in ${rows}. The one with ${label(first.row)} had ${first.row.values.get(column)} and now has ${first.now.values.get(column)}.`
					: `the column ${table}.${column} is gone, and ${rows} had a value in it.`,
				{ table, columns: [column] }
			);
		}
	}

	return failures;
}

/**
 * Pairs each row from before with one from after. Without a primary key several can look alike, so a
 * row gives up its partner for another that fits if that lets one more row be paired. What's left
 * has no partner that fits, and is paired with whatever remains.
 */
function pairUp(before: Row[], after: Row[], fits: (row: Row, now: Row) => boolean) {
	const partners = new Map<Row, Row>();
	const place = (row: Row, tried: Set<Row>): boolean =>
		after.some((now) => {
			if (tried.has(now) || !fits(row, now)) return false;
			tried.add(now);
			const holder = partners.get(now);
			if (holder && !place(holder, tried)) return false;
			partners.set(now, row);
			return true;
		});
	for (const row of before) place(row, new Set());

	const found = new Map([...partners].map(([now, row]) => [row, now]));
	const spare = after.filter((now) => !partners.has(now));
	return before.map((row): [Row, Row | undefined] => [row, found.get(row) ?? spare.shift()]);
}

const count = (rows: number) => `${rows} ${rows === 1 ? 'row' : 'rows'}`;
