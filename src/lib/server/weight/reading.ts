/** Reads a weight that a device or another service sent, such as IFTTT. See ADR 0031. */
import { createHash } from 'node:crypto';
import { toKg, type WeightUnit } from '#lib/ui/weight.ts';
import { isDay } from '../goals/days.ts';
import type { Weight } from './weights.ts';

/** Outside this it's a mistake, such as a weight in the wrong unit. */
const MIN_KG = 20;
const MAX_KG = 500;

const UNITS = new Map<string, WeightUnit>([
	['kg', 'kg'],
	['kgs', 'kg'],
	['kilogram', 'kg'],
	['kilograms', 'kg'],
	['lb', 'lb'],
	['lbs', 'lb'],
	['pound', 'lb'],
	['pounds', 'lb']
]);

type Reading = Pick<Weight, 'id' | 'kg' | 'day' | 'time'>;

/**
 * The weight to save, or what's wrong with what was sent. The problem never quotes it. `timeZone` is
 * the person's own, for a time that comes with an offset.
 */
export function readReading(
	sent: { weight?: unknown; unit?: unknown; time?: unknown },
	userId: number,
	timeZone: string
): { reading: Reading } | { problem: string } {
	const unit = typeof sent.unit === 'string' && UNITS.get(sent.unit.trim().toLowerCase());
	if (!unit) return { problem: 'unit has to be kg or lb.' };

	const weight = readNumber(sent.weight);
	if (weight === undefined) return { problem: 'weight has to be a number, such as 70.5.' };
	const kg = toKg(unit, [weight]);
	if (!(kg >= MIN_KG && kg <= MAX_KG)) {
		return { problem: `weight has to be from ${MIN_KG} to ${MAX_KG} kg.` };
	}

	const taken = typeof sent.time === 'string' ? readTime(sent.time, timeZone) : undefined;
	if (!taken) {
		return {
			problem: 'time has to look like 2020-07-08T04:17:06+05:00 or July 8, 2020 at 04:17AM.'
		};
	}
	const { moment, day, time } = taken;
	return { reading: { id: readingId(userId, moment, kg), kg, day, time } };
}

function readNumber(sent: unknown): number | undefined {
	if (typeof sent === 'number') return sent;
	if (typeof sent === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(sent)) return Number(sent);
}

/**
 * The same person, moment and weight always give the same ID, so a repeat can be told apart. It uses
 * the moment as it was sent, because the saved time has no seconds and depends on the time zone.
 */
function readingId(userId: number, moment: string, kg: number): string {
	const hash = createHash('sha256')
		.update(JSON.stringify([userId, moment, kg]))
		.digest('hex');
	// The 8s mark a UUID made in a way of our own.
	return [
		hash.slice(0, 8),
		hash.slice(8, 12),
		`8${hash.slice(12, 15)}`,
		`8${hash.slice(15, 18)}`,
		hash.slice(18, 30)
	].join('-');
}

interface Taken {
	/** To the millisecond. In UTC and ending in Z, or as written if it came with no offset. */
	moment: string;
	day: string;
	time: string;
}

function readTime(sent: string, timeZone: string): Taken | undefined {
	return readIso(sent.trim(), timeZone) ?? readIftttDate(sent.trim());
}

const ISO =
	/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2})(?:[.,](\d+))?)?(Z|([+-])(\d{2})(?::?(\d{2}))?)?$/i;

function readIso(sent: string, timeZone: string): Taken | undefined {
	const match = ISO.exec(sent);
	if (!match) return;
	const [, day, time, seconds = '00', fraction = '', offset, sign, hours, minutes = '00'] = match;
	const written = `${time}:${seconds}.${fraction.slice(0, 3).padEnd(3, '0')}`;
	if (!isDay(day) || !isClock(time) || Number(seconds) > 59) return;
	if (!offset) return { moment: `${day}T${written}`, day, time };

	if (Number(hours ?? 0) > 23 || Number(minutes) > 59) return;
	const ahead = (Number(hours ?? 0) * 60 + Number(minutes)) * (sign === '-' ? -1 : 1);
	const moment = new Date(Date.parse(`${day}T${written}Z`) - ahead * 60_000);
	const local = localTime(moment, timeZone);
	return isDay(local.day) ? { moment: moment.toISOString(), ...local } : undefined;
}

const MONTHS = [
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december'
];

/** IFTTT's own way of writing a time, such as "July 8, 2020 at 04:17AM". It never has an offset. */
function readIftttDate(sent: string): Taken | undefined {
	const match = /^([a-z]{3,9}) (\d{1,2}), (\d{4}) at (\d{1,2}):(\d{2}) ?(am|pm)$/i.exec(sent);
	if (!match) return;
	const [, name, date, year, hours, minutes, half] = match;
	// Short names are fine too, such as Jul. An unknown one makes month 0, which isn't a day.
	const month = MONTHS.findIndex((month) => month.startsWith(name.toLowerCase())) + 1;
	const hour = Number(hours);
	if (hour < 1 || hour > 12) return;
	const day = `${year}-${twoDigits(month)}-${twoDigits(date)}`;
	const time = `${twoDigits((hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0))}:${minutes}`;
	if (!isDay(day) || !isClock(time)) return;
	return { moment: `${day}T${time}:00.000`, day, time };
}

const twoDigits = (value: number | string) => String(value).padStart(2, '0');

const isClock = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

function localTime(moment: Date, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(moment);
	const part = (type: string) => parts.find((p) => p.type === type)!.value;
	return {
		day: `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`,
		time: `${part('hour')}:${part('minute')}`
	};
}
