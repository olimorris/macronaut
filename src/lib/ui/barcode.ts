/**
 * Barcodes as they're typed, scanned and compared. A UPC-A barcode is an EAN-13 one without its
 * leading zero, and a UPC-E one is a shortened UPC-A, so all three are kept as 13 digits.
 */

/** Whether the last digit is the right check digit for the others. */
function checks(digits: string) {
	let sum = 0;
	for (let i = 0; i < digits.length - 1; i++) {
		// The digit next to the check digit counts three times, and so does every other one from there.
		sum += Number(digits[i]) * ((digits.length - i) % 2 === 0 ? 3 : 1);
	}
	return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

/** The 13 digits that an 8-digit UPC-E barcode is short for. */
function expand(short: string) {
	const [system, a, b, c, d, e, last, check] = short;
	const middle =
		last <= '2'
			? `${a}${b}${last}0000${c}${d}${e}`
			: last === '3'
				? `${a}${b}${c}00000${d}${e}`
				: last === '4'
					? `${a}${b}${c}${d}00000${e}`
					: `${a}${b}${c}${d}${e}0000${last}`;
	return `0${system}${middle}${check}`;
}

/** The UPC-E barcode for 13 digits, if they can be shortened to one. */
function shorten(barcode: string) {
	const [, system, a, b, c, d, e, , , f, g, h, check] = barcode;
	return [
		`${a}${b}${f}${g}${h}${c}`,
		`${a}${b}${c}${g}${h}3`,
		`${a}${b}${c}${d}${h}4`,
		`${a}${b}${c}${d}${e}${h}`
	]
		.map((middle) => `${system}${middle}${check}`)
		.find((short) => /^[01]/.test(short) && expand(short) === barcode);
}

/**
 * The barcode as it's saved and looked up: 13 digits, or 8 for an EAN-8 one. Null if it isn't a
 * barcode, such as when a digit was mistyped.
 */
export function readBarcode(text: string): string | null {
	const digits = text.replace(/[\s-]/g, '');
	if (!/^(\d{8}|\d{12,13})$/.test(digits)) return null;
	if (digits.length > 8) return checks(digits) ? digits.padStart(13, '0') : null;

	// Eight digits can be EAN-8 or UPC-E. An EAN-8 barcode on a product doesn't start with 0.
	const ean = checks(digits) ? digits : null;
	const upc = /^[01]/.test(digits) && checks(expand(digits)) ? expand(digits) : null;
	return digits.startsWith('0') ? (upc ?? ean) : (ean ?? upc);
}

/** Every way that a barcode from `readBarcode` can be written, starting with itself. */
export function writtenForms(barcode: string): string[] {
	if (barcode.length !== 13 || !barcode.startsWith('0')) return [barcode];
	const short = shorten(barcode);
	return [barcode, barcode.slice(1), ...(short ? [short] : [])];
}
