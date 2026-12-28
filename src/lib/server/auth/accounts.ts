import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { hashPassword, passwordProblem } from './passwords.ts';

export type User = typeof users.$inferSelect;

export interface NewAccount {
	username: string;
	/** Blank for none. */
	email: string;
	password: string;
	role: User['role'];
}

const USERNAME_TAKEN = 'That username is taken.';

export type AccountProblems = Partial<Record<'username' | 'email' | 'password', string>>;

/** The form of a username or email that's stored and looked up, so that case doesn't matter. */
export const loginKey = (login: string) => login.trim().normalize('NFKC').toLowerCase();

/** Finds an account by email or username. Only emails have an `@`. */
export function findUser(db: Db, login: string): User | undefined {
	const key = loginKey(login);
	return db
		.select()
		.from(users)
		.where(eq(key.includes('@') ? users.email : users.usernameKey, key))
		.get();
}

export const hasAccounts = (db: Db) =>
	db.select({ id: users.id }).from(users).limit(1).get() !== undefined;

/**
 * Creates an account. This is the only place that does.
 *
 * `claim` is the caller's right to create it, such as an unused invite. It runs in the same
 * transaction, just before the account is added, so two requests can't both use one claim. If it
 * returns false there's no account, and `problems` is empty.
 */
export async function createAccount(
	db: Db,
	{ username, email, password, role }: NewAccount,
	claim: () => boolean
): Promise<{ user: User } | { problems: AccountProblems }> {
	const values = {
		username: username.trim(),
		usernameKey: loginKey(username),
		email: loginKey(email) || null,
		role
	};

	const problems = findProblems(values, password);
	if (Object.keys(problems).length > 0) return { problems };

	const passwordHash = await hashPassword(password);

	return db.transaction(
		() => {
			const taken: AccountProblems = {};
			if (findUser(db, values.usernameKey)) taken.username = USERNAME_TAKEN;
			if (values.email && findUser(db, values.email)) taken.email = 'That email is taken.';
			if (Object.keys(taken).length > 0) return { problems: taken };

			if (!claim()) return { problems: {} };
			return {
				user: db
					.insert(users)
					.values({ ...values, passwordHash })
					.returning()
					.get()
			};
		},
		{ behavior: 'immediate' }
	);
}

/**
 * Changes someone's username. Returns what's wrong with the new one, or undefined once it's saved.
 *
 * Everything else goes by the account's ID, so nothing else changes. Scales send a username, so
 * their codes keep the one they were made with (ADR 0051).
 */
export function changeUsername(db: Db, userId: number, typed: string): string | undefined {
	const username = typed.trim();
	const usernameKey = loginKey(typed);
	const problem = usernameProblem(usernameKey);
	if (problem) return problem;

	return db.transaction(
		() => {
			const holder = findUser(db, usernameKey);
			// Their own name, in other capitals, isn't taken.
			if (holder && holder.id !== userId) return USERNAME_TAKEN;
			db.update(users).set({ username, usernameKey }).where(eq(users.id, userId)).run();
		},
		{ behavior: 'immediate' }
	);
}

function usernameProblem(usernameKey: string): string | undefined {
	if (!usernameKey) return 'Enter a username.';
	if (usernameKey.includes('@')) return "A username can't contain @.";
	if (usernameKey.length > 50) return 'Use at most 50 characters.';
	if (/\p{Cc}/u.test(usernameKey)) return 'Use only letters, numbers and symbols.';
}

function findProblems(
	{ usernameKey, email }: { usernameKey: string; email: string | null },
	password: string
): AccountProblems {
	const problems: AccountProblems = {};

	const username = usernameProblem(usernameKey);
	if (username) problems.username = username;

	if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email))) {
		problems.email = 'Enter an email like ann@example.com, or leave it empty.';
	}

	const problem = passwordProblem(password);
	if (problem) problems.password = problem;

	return problems;
}

/** Changes with each new password, even to the same one. So it tells whether there's been a reset. */
export const passwordHashOf = (db: Db, userId: number) =>
	db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).get()?.hash;
