import { describe, expect, test } from 'vitest';
import { AWAY, makeGate } from './gate.ts';

const A = '5000157024855';
const B = '5449000000996';

/** Feeds pictures in, and returns what got looked up. */
function watch(gate: ReturnType<typeof makeGate>, pictures: (string | null)[]) {
	return pictures.filter((barcode) => gate.sees(barcode));
}

const blank = (count: number) => Array<null>(count).fill(null);

describe('the barcodes the camera acts on', () => {
	test('one has to be in two pictures running', () => {
		expect(watch(makeGate(), [A, null, A])).toEqual([]);
		expect(watch(makeGate(), [A, A])).toEqual([A]);
	});

	test('pictures either side of a pause do not count as running', () => {
		const gate = makeGate();
		gate.sees(A);
		gate.stopped();
		expect(gate.sees(A)).toBe(false);
	});

	test('the packet just added is not read again while it stays in view, blur and all', () => {
		const gate = makeGate();
		gate.hold(A);

		const pictures = [A, A, ...blank(AWAY - 1), A, A, ...blank(AWAY - 1), A, A];

		expect(watch(gate, pictures)).toEqual([]);
	});

	test('once it has been out of view, it is read again', () => {
		const gate = makeGate();
		gate.hold(A);

		expect(watch(gate, [...blank(AWAY), A, A])).toEqual([A]);
	});

	test('another barcode is read straight away, and then the first one can be', () => {
		const gate = makeGate();
		gate.hold(A);

		expect(watch(gate, [A, B, B, A, A])).toEqual([B, A]);
	});
});
