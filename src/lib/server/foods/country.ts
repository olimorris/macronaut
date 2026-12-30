import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export const COUNTRIES = ['uk', 'us', 'other'] as const;
export type Country = (typeof COUNTRIES)[number];

const UK_ZONES = [
	'Europe/London',
	'Europe/Belfast',
	'Europe/Jersey',
	'Europe/Guernsey',
	'Europe/Isle_of_Man',
	'GB',
	'GB-Eire'
];

/** The zones IANA's `zone1970.tab` lists for the US, then the old names for them. */
const US_ZONES = [
	'America/New_York',
	'America/Detroit',
	'America/Chicago',
	'America/Menominee',
	'America/Denver',
	'America/Boise',
	'America/Phoenix',
	'America/Los_Angeles',
	'America/Anchorage',
	'America/Juneau',
	'America/Sitka',
	'America/Metlakatla',
	'America/Yakutat',
	'America/Nome',
	'America/Adak',
	'Pacific/Honolulu',
	'America/Indianapolis',
	'America/Fort_Wayne',
	'America/Louisville',
	'America/Knox_IN',
	'America/Shiprock',
	'Navajo'
];

/** Every zone that starts with one of these is in the US. */
const US_PREFIXES = ['America/Kentucky/', 'America/Indiana/', 'America/North_Dakota/', 'US/'];

function guess(timeZone: string | null): Country {
	if (!timeZone) return 'other';
	if (UK_ZONES.includes(timeZone)) return 'uk';
	const inUs =
		US_ZONES.includes(timeZone) || US_PREFIXES.some((prefix) => timeZone.startsWith(prefix));
	return inUs ? 'us' : 'other';
}

/** The country the person picked. Until they pick one, it's guessed from their time zone. */
export function countryFor(db: Db, userId: number): Country {
	const user = db
		.select({ country: users.country, timeZone: users.timeZone })
		.from(users)
		.where(eq(users.id, userId))
		.get();
	return user?.country ?? guess(user?.timeZone ?? null);
}

export function setCountry(db: Db, userId: number, value: Country) {
	db.update(users).set({ country: value }).where(eq(users.id, userId)).run();
}
