// Sets a new password for an account. See "Reset a password" in the README.
//
//     node scripts/reset-password.ts <email or username>
//
// Node runs this file as it is, with only the production dependencies. It needs `drizzle/` and
// `src/lib/server/`, and what they import has to be named with its file extension.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { findUser } from '../src/lib/server/auth/accounts.ts';
import { passwordProblem } from '../src/lib/server/auth/passwords.ts';
import { resetPassword } from '../src/lib/server/auth/reset.ts';
import { openDatabase } from '../src/lib/server/db/index.ts';

async function main() {
	const [login, ...extra] = process.argv.slice(2);
	if (!login || extra.length > 0) {
		throw new Error('Usage: node scripts/reset-password.ts <email or username>');
	}

	// Opening the database would create it, which would hide a mistake in the path.
	const path = process.env.DATABASE_PATH;
	if (path && !existsSync(path)) throw new Error(`There's no database at ${path}.`);
	const db = openDatabase(path, join(import.meta.dirname, '../drizzle'));

	try {
		const user = findUser(db, login);
		if (!user) throw new Error(`There's no account with the email or username "${login}".`);

		const password = await askForPassword(user.username);
		const problem = passwordProblem(password);
		if (problem) throw new Error(`${problem} The password hasn't changed.`);

		await resetPassword(db, user, password);
		console.log(`${user.username} has a new password, and is signed out on every device.`);
	} finally {
		db.$client.close();
	}
}

/** Asks twice in a terminal, without showing what's typed. Otherwise reads one line of input. */
async function askForPassword(username: string): Promise<string> {
	const { isTTY } = process.stdin;
	const hidden = new Writable({ write: (_chunk, _encoding, done) => done() });
	const input = createInterface({ input: process.stdin, output: hidden, terminal: isTTY });
	const lines = input[Symbol.asyncIterator]();

	async function ask(question: string) {
		if (isTTY) process.stdout.write(question);
		const { value, done } = await lines.next();
		if (isTTY) process.stdout.write('\n');
		if (done) throw new Error("No password was given. The password hasn't changed.");
		return value;
	}

	try {
		const password = await ask(`New password for ${username} (at least 15 characters): `);
		if (isTTY && (await ask('The same password again: ')) !== password) {
			throw new Error("Those don't match. The password hasn't changed.");
		}
		return password;
	} finally {
		input.close();
	}
}

try {
	await main();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
