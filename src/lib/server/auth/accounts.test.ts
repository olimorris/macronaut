import { afterEach, beforeEach, expect, test } from 'vitest';
import { changeUsername, findUser, type User } from './accounts.ts';
import { addAccount, openTestDatabase } from './testing.ts';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;

beforeEach(async () => {
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
	await addAccount(db, 'Zoë');
});

afterEach(() => db.$client.close());

const now = () => findUser(db, 'ann@example.com');

test.each([
	['an empty name', '  ', 'Enter a username.'],
	['an @', 'ann@home', "A username can't contain @."],
	['51 characters', 'x'.repeat(51), 'Use at most 50 characters.'],
	['a control character', 'an\u0007n', 'Use only letters, numbers and symbols.'],
	["someone else's name in other capitals", ' ZOË ', 'That username is taken.']
])('a rename to %s is refused, and changes nothing', (_, typed, problem) => {
	expect(changeUsername(db, ann.id, typed)).toBe(problem);

	expect(now()).toEqual(ann);
});

test('a rename to 50 characters saves, without the spaces around it', () => {
	const name = 'X'.repeat(50);

	expect(changeUsername(db, ann.id, ` ${name} `)).toBeUndefined();

	expect(now()).toEqual({ ...ann, username: name, usernameKey: 'x'.repeat(50) });
});

test('only the capitals of your own name can change', () => {
	expect(changeUsername(db, ann.id, 'aNN')).toBeUndefined();

	expect(now()).toEqual({ ...ann, username: 'aNN' });
});

test('an old username is free for someone else', () => {
	changeUsername(db, ann.id, 'Beth');

	expect(changeUsername(db, findUser(db, 'zoë')!.id, 'Ann')).toBeUndefined();

	expect(findUser(db, 'ann')?.email).toBe('zoë@example.com');
});
