import { dayAfter, localDay } from '#lib/offline/moment.ts';

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });

/** Such as "3 December", with the year when it isn't this one. */
export function dateOf(moment: Date, now: Date): string {
	const year = moment.getFullYear();
	return date.format(moment) + (year === now.getFullYear() ? '' : ` ${year}`);
}

/** Such as "today at 18:20", "yesterday at 18:20" or "3 December at 18:20". */
export function timeOf(moment: Date, now: Date): string {
	const day = localDay(moment);
	const today = localDay(now);
	const said =
		day === today ? 'today' : day === dayAfter(today, -1) ? 'yesterday' : dateOf(moment, now);
	return `${said} at ${time.format(moment)}`;
}
