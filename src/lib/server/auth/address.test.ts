import { expect, test, vi } from 'vitest';
import { visitorAddress } from './address.ts';

const from = (address: string) => visitorAddress({ getClientAddress: () => address });

test.each([
	[
		'two IPv6 addresses in one network',
		'2001:db8:1:2::5',
		'2001:DB8:1:2:aaaa:bbbb:cccc:dddd',
		true
	],
	['two IPv6 networks', '2001:db8:1:2::5', '2001:db8:1:3::5', false],
	['short and full IPv6', '2001:db8::1', '2001:0db8:0000:0000:1:2:3:4', true],
	['IPv4, plain and inside IPv6', '192.0.2.1', '::ffff:192.0.2.1', true],
	['two IPv4 addresses', '192.0.2.1', '192.0.2.2', false]
])('%s', (_, a, b, same) => {
	expect(from(a) === from(b)).toBe(same);
});

test("a request whose address can't be found still gets a limit", () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});

	const address = visitorAddress({
		getClientAddress: () => {
			throw new Error('Address header was missing');
		}
	});

	expect(address).toBe('unknown');
});
