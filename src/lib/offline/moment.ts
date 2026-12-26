import { dayTitle } from '#lib/ui/format.ts';

/** The date on this device's clock, as YYYY-MM-DD. */
export function localDay(moment: Date): string {
	const pad = (value: number, length = 2) => String(value).padStart(length, '0');
	return `${pad(moment.getFullYear(), 4)}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** Such as "at 14:05", or "on Sat 26 December at 14:05" once that isn't today. */
export function momentText(moment: Date, now: Date): string {
	const time = moment.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
	const day = localDay(moment);
	return day === localDay(now) ? `at ${time}` : `on ${dayTitle(day, 'short')} at ${time}`;
}

/** The day `count` days after a plain YYYY-MM-DD one. Null if it isn't a day. */
export function dayAfter(day: string, count: number): string | null {
	const date = new Date(`${day}T00:00:00Z`);
	if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(day)) return null;
	date.setUTCDate(date.getUTCDate() + count);
	return date.toISOString().slice(0, 10);
}
