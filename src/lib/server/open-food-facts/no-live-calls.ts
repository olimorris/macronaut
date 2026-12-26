/** Runs before every test file. Tests use the saved answers in `responses/`, through `testing.ts`. */
import { afterEach } from 'vitest';

/** Addresses that code under test tried to call. The code itself may treat it as an outage. */
export const liveCalls: string[] = [];

const real = globalThis.fetch;

globalThis.fetch = async (input, init) => {
	const address = input instanceof Request ? input.url : String(input);
	if (/openfoodfacts\./.test(address)) {
		liveCalls.push(address);
		throw new Error(`A test tried to call ${address}`);
	}
	return real(input, init);
};

afterEach(() => {
	const [address] = liveCalls.splice(0);
	if (address) throw new Error(`A test tried to call ${address}. Use testing.ts instead.`);
});
