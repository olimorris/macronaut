import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db/index.ts';
import {
	createAccount,
	hasAccounts,
	type AccountProblems,
	type NewAccount,
	type User
} from './accounts.ts';
import { sha256 } from './tokens.ts';

/** Leaves out I, L, O and U, which are easy to misread. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Only this server process knows the code, so a restart makes a new one. */
let codeHash: string | undefined;

/** Prints a new setup code in the server's log, if there are no accounts yet. */
export function printSetupCode(db: Db) {
	codeHash = undefined;
	if (hasAccounts(db)) return;

	// 24 characters of 5 bits each, so 120 bits.
	const code = Array.from(randomBytes(24), (byte) => LETTERS[byte % 32]).join('');
	codeHash = sha256(code);
	console.log(
		`\nMacronaut has no accounts yet. Open it in a browser and enter this setup code:\n\n` +
			`    ${code.match(/.{6}/g)!.join('-')}\n`
	);
}

type FirstAccount = Omit<NewAccount, 'role'> & { code: string };

/** Creates the admin account for whoever has the setup code. `closed` means someone already has. */
export async function createFirstAccount(
	db: Db,
	{ code, ...account }: FirstAccount
): Promise<{ user: User } | { closed: true } | { problems: AccountProblems & { code?: string } }> {
	if (hasAccounts(db)) return { closed: true };
	if (!isSetupCode(code)) {
		return { problems: { code: "That isn't the setup code. Check the server's log." } };
	}

	const result = await createAccount(db, { ...account, role: 'admin' }, () => !hasAccounts(db));

	if ('user' in result) codeHash = undefined;
	else if (hasAccounts(db)) return { closed: true };
	return result;
}

function isSetupCode(input: string) {
	if (!codeHash) return false;
	const typed = sha256(input.toUpperCase().replace(/[\s-]/g, ''));
	return timingSafeEqual(Buffer.from(typed), Buffer.from(codeHash));
}
