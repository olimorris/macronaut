/** Sums on plain YYYY-MM-DD days. They're done in UTC, where every day is 24 hours long. */

export function isDay(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** How many days there are from one to another, both included. None if they're the wrong way round. */
export function countDays(from: string, to: string): number {
	const time = (day: string) => new Date(`${day}T00:00:00Z`).getTime();
	return Math.max(0, Math.round((time(to) - time(from)) / (24 * 60 * 60 * 1000)) + 1);
}

export function addDays(day: string, count: number): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + count);
	return date.toISOString().slice(0, 10);
}
