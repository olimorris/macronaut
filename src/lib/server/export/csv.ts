/** A text cell is made safe for spreadsheets. A number is written as it is, and null is empty. */
export type Cell = string | number | null;

/** A spreadsheet may run a cell that starts with one of these as a formula. */
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: Cell): string {
	if (value === null) return '';
	if (typeof value === 'number') return String(value);
	const text = FORMULA.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A CSV file with a header row. It starts with a byte order mark, so that Excel reads accents. */
export function csv(header: string[], rows: Cell[][]): string {
	return '\uFEFF' + [header, ...rows].map((row) => row.map(cell).join(',') + '\r\n').join('');
}
