import { describe, expect, test } from 'vitest';
import { readBarcode, writtenForms } from './barcode.ts';

describe('reading a barcode', () => {
	test.each([
		['EAN-13', '5000157024671', '5000157024671'],
		['EAN-13 with spaces', ' 5 000157 024671 ', '5000157024671'],
		['EAN-8', '96385074', '96385074'],
		['UPC-A', '049000006346', '0049000006346'],
		['UPC-A with its leading zero', '0049000006346', '0049000006346'],
		['UPC-E', '04963406', '0049000006346'],
		// One for each way of shortening, from the UPC-E rules.
		['UPC-E ending in 3', '01234531', '0012300000451'],
		['UPC-E ending in 4', '01234543', '0012340000053'],
		['UPC-E ending in 5 to 9', '01234565', '0012345000065']
	])('%s', (_, typed, barcode) => {
		expect(readBarcode(typed)).toBe(barcode);
	});

	test.each(['', '5000157024672', '96385075', '12345', '50001570246710', '500015702467x', 'beans'])(
		'"%s" is refused',
		(typed) => {
			expect(readBarcode(typed)).toBeNull();
		}
	);
});

test.each([
	['0049000006346', ['0049000006346', '049000006346', '04963406']],
	['0012300000451', ['0012300000451', '012300000451', '01234531']],
	['0012340000053', ['0012340000053', '012340000053', '01234543']],
	['0012345000065', ['0012345000065', '012345000065', '01234565']],
	// Has no zeros to leave out.
	['0036000291452', ['0036000291452', '036000291452']],
	['5000157024671', ['5000157024671']],
	['96385074', ['96385074']]
])('the ways to write %s', (barcode, forms) => {
	expect(writtenForms(barcode)).toEqual(forms);
});
