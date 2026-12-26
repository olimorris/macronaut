import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { SCHEMA } from './migrations.ts';
import { checkSchema } from './schema.ts';
import { root, schema, write } from './testing.ts';

describe('schema', { timeout: 30_000 }, () => {
	test('catches a change no migration covers, and shows it', () => {
		write(SCHEMA, schema(", nickname: text('nickname')"));

		expect(checkSchema(root)).toEqual([expect.stringMatching(/`people` ADD `nickname`/)]);
		expect(existsSync(join(root, 'drizzle/meta/0001_snapshot.json'))).toBe(false);
	});

	test('fails, and names the columns, when drizzle-kit would ask about a rename', () => {
		write(SCHEMA, schema().replace("text('email')", "text('address')"));

		expect(checkSchema(root)).toEqual([
			expect.stringContaining('people.address is new, people.email is gone')
		]);
	});

	test("fails when drizzle-kit can't read the snapshots", () => {
		write('drizzle/meta/0000_snapshot.json', '{}');

		expect(checkSchema(root)).toEqual([expect.stringContaining("drizzle-kit couldn't compare")]);
	});
});
