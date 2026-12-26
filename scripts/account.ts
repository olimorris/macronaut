// What the commands that change one account share. Node runs this file as it is, with only the
// production dependencies. It needs `drizzle/` and `src/lib/server/`, and what they import has to be
// named with its file extension.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findUser, type User } from '../src/lib/server/auth/accounts.ts';
import { openDatabase, type Db } from '../src/lib/server/db/index.ts';

/**
 * Runs a command on the account named by its only argument. If something's wrong, it prints the
 * message and sets a non-zero exit code.
 */
export async function runOnAccount(
	script: string,
	command: (db: Db, user: User) => void | Promise<void>
) {
	try {
		const [login, ...extra] = process.argv.slice(2);
		if (!login || extra.length > 0) {
			throw new Error(`Usage: node scripts/${script} <email or username>`);
		}

		// Opening the database would create it, which would hide a mistake in the path.
		const path = process.env.DATABASE_PATH;
		if (path && !existsSync(path)) throw new Error(`There's no database at ${path}.`);
		const db = openDatabase(path, join(import.meta.dirname, '../drizzle'));

		try {
			const user = findUser(db, login);
			if (!user) throw new Error(`There's no account with the email or username "${login}".`);
			await command(db, user);
		} finally {
			db.$client.close();
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	}
}
