import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { prepareZXingModule, writeBarcode, type WriteInputBarcodeFormat } from 'zxing-wasm/writer';
import { readBarcode } from '#lib/ui/barcode.ts';

const file = (path: string) => readFileSync(createRequire(import.meta.url).resolve(path));

/** Every address the reader asked for. */
let asked: string[];

beforeEach(() => {
	asked = [];
	vi.stubGlobal('fetch', async (address: string) => {
		asked.push(String(address));
		return new Response(file('zxing-wasm/reader/zxing_reader.wasm'), {
			headers: { 'content-type': 'application/wasm' }
		});
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

/** A picture of a barcode with white around it, as a camera would give. */
async function picture(format: WriteInputBarcodeFormat, digits: string) {
	prepareZXingModule({
		overrides: { wasmBinary: new Uint8Array(file('zxing-wasm/writer/zxing_writer.wasm')).buffer }
	});
	const { symbol } = await writeBarcode(digits, { format });
	const bar = 3;
	const edge = 40;
	const width = symbol.width * bar + edge * 2;
	const height = 120;
	const data = new Uint8ClampedArray(width * height * 4).fill(255);
	for (let y = 20; y < 100; y++) {
		for (let x = 0; x < symbol.width * bar; x++) {
			data.fill(
				symbol.data[Math.floor(x / bar)],
				(y * width + x + edge) * 4,
				(y * width + x + edge) * 4 + 3
			);
		}
	}
	return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

test('reads each kind of barcode, with a reader that comes from the app itself', async () => {
	const { loadReader, readPicture } = await import('./reader.ts');
	await loadReader();

	const read = async (format: WriteInputBarcodeFormat, digits: string) =>
		readBarcode((await readPicture(await picture(format, digits))) ?? '');
	expect(await read('EAN13', '5000157024671')).toBe('5000157024671');
	expect(await read('EAN8', '96385074')).toBe('96385074');
	expect(await read('UPCA', '049000006346')).toBe('0049000006346');
	expect(await read('UPCE', '04963406')).toBe('0049000006346');

	// An address with no host is on whatever served the page.
	expect(asked).toEqual([expect.stringMatching(/^\/[^/].*zxing_reader.*\.wasm/)]);
});
