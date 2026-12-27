/** How numbers and days are written on screen. */

/** A whole number, such as 1,331. */
export const whole = (value: number) => Math.round(value).toLocaleString('en-GB');

/** At most one decimal, for the smaller totals. */
export const fine = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 1 });

/** A value as it's put in a field to be edited. Empty when there's none. */
export const editable = (value: number | null) =>
	value === null ? '' : value.toLocaleString('en-GB', { maximumFractionDigits: 2 });

/**
 * The number typed in a field: null when it's blank, and NaN when it isn't a number of zero or
 * more. Commas are only accepted between thousands, so that 2,5 isn't read as 25.
 */
export function parseNumber(text: string): number | null {
	const typed = text.trim();
	if (!typed) return null;
	if (!/^(\d{1,3}(,\d{3})+|\d*)(\.\d*)?$/.test(typed) || !/\d/.test(typed)) return NaN;
	const value = Number(typed.replaceAll(',', ''));
	return Number.isFinite(value) ? value : NaN;
}

/** Parts of a plain YYYY-MM-DD day, such as `Sat`, `26` and `December`. */
function parts(day: string, length: 'short' | 'long' | 'narrow') {
	const format = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'UTC',
		weekday: length,
		day: 'numeric',
		month: 'long'
	}).formatToParts(new Date(`${day}T00:00:00Z`));
	return (type: string) => format.find((part) => part.type === type)!.value;
}

/** Such as "Sat 26 December". */
export function dayTitle(day: string, length: 'short' | 'long') {
	const part = parts(day, length);
	return `${part('weekday')} ${part('day')} ${part('month')}`;
}

/** Names the button that removes a food: "Remove from today", or "Remove from Fri 25 December". */
export const removeFrom = (day: string, today: string) =>
	`Remove from ${day === today ? 'today' : dayTitle(day, 'short')}`;

/** Such as "Today, 26 Dec" or "Fri, 25 Dec", with the year when it isn't this one. */
export function dayLabel(day: string, today: string) {
	const date = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'UTC',
		day: 'numeric',
		month: 'short',
		year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
	}).format(new Date(`${day}T00:00:00Z`));
	return `${day === today ? 'Today' : parts(day, 'short')('weekday')}, ${date}`;
}

/** As `dayTitle`, with the year when it isn't this one. */
export function dateTitle(day: string, today: string, length: 'short' | 'long' = 'short') {
	const year = day.slice(0, 4);
	return dayTitle(day, length) + (year === today.slice(0, 4) ? '' : ` ${year}`);
}

export const weekday = (day: string, length: 'long' | 'narrow') => parts(day, length)('weekday');
