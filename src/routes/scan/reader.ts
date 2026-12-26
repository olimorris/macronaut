/** Reads barcodes out of pictures with WebAssembly that the app serves itself. */
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Left alone, the library downloads this file from a public CDN.
prepareZXingModule({ overrides: { locateFile: () => wasm } });

/** Fetches the reader, so that a failure shows before anyone holds up a packet. */
export const loadReader = () => prepareZXingModule({ fireImmediately: true });

/** The digits of a barcode in the picture, if there's one. */
export async function readPicture(picture: ImageData): Promise<string | undefined> {
	const [found] = await readBarcodes(picture, {
		formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'],
		maxNumberOfSymbols: 1
	});
	return found?.text;
}
