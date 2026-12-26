import { Secret, TOTP } from 'otpauth';
import { encode } from 'uqr';

// These are the settings every authenticator app supports. Some ignore any others.
const PERIOD = 30;
const settings = { issuer: 'Macronaut', algorithm: 'SHA1', digits: 6, period: PERIOD };

/** A new random key of 160 bits, in base32. */
export const newKey = () => new Secret({ size: 20 }).base32;

/**
 * The 30-second period a code belongs to, or undefined if it's wrong. It allows one period either
 * side of now, for clocks that differ. `after` is the last period used, and only later ones match.
 */
export function matchingPeriod(key: string, code: string, after: number | null) {
	const timestamp = Date.now();
	const totp = new TOTP({ ...settings, secret: key });
	const token = code.replace(/\s/g, '');
	const delta = totp.validate({ token, timestamp, window: 1, afterCounter: after });
	return delta === null ? undefined : totp.counter({ timestamp }) + delta;
}

/** The QR code an authenticator app scans, as an SVG path on a grid of `size` squares. */
export function drawQrCode(key: string, username: string) {
	const uri = new TOTP({ ...settings, label: username, secret: key }).toString();
	// Scanners need an empty border of four squares.
	const { size, data } = encode(uri, { ecc: 'M', border: 4 });
	const path = data
		.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
		.join('');
	return { size, path };
}
