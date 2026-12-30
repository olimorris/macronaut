import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openDatabase, type Db } from '../db';
import { users } from '../db/schema';
import { addUser } from '../db/testing';
import { countryFor, setCountry } from './country';

let db: Db;
let ann: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
});

afterEach(() => {
	db.$client.close();
});

const moveTo = (timeZone: string | null) =>
	db.update(users).set({ timeZone }).where(eq(users.id, ann)).run();

test.each([
	['Europe/London', 'uk'],
	['Europe/Isle_of_Man', 'uk'],
	['GB-Eire', 'uk'],
	['America/Chicago', 'us'],
	['America/Indiana/Knox', 'us'],
	['US/Pacific', 'us'],
	['Pacific/Honolulu', 'us'],
	['Europe/Paris', 'other'],
	['America/Toronto', 'other'],
	['America/Puerto_Rico', 'other'],
	[null, 'other']
])('with no choice, the time zone %s gives %s', (timeZone, country) => {
	moveTo(timeZone);

	expect(countryFor(db, ann)).toBe(country);
});

test('the guess follows the time zone, and a picked country stays', () => {
	moveTo('Europe/London');
	expect(countryFor(db, ann)).toBe('uk');
	moveTo('America/Chicago');
	expect(countryFor(db, ann)).toBe('us');

	setCountry(db, ann, 'other');
	moveTo('Europe/London');

	expect(countryFor(db, ann)).toBe('other');
});
