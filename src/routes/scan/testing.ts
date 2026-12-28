/** A pretend camera for tests in Chrome, and a pretend Open Food Facts for the app they run. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'puppeteer-core';
import { readBarcode } from '#lib/ui/barcode.ts';

/** Barcodes that the pretend Open Food Facts can't answer for, and doesn't have. */
export const DOWN = '5000000000005';
export const NOBODY_HAS = '5012345678900';

/** Has the app ask a stand-in. Call it before `startApp()`, with a folder to put the stand-in in. */
export function pretendOpenFoodFacts(folder: string) {
	const file = join(folder, 'open-food-facts.mjs');
	writeFileSync(
		file,
		`const real = globalThis.fetch;
		globalThis.fetch = async (address, init) => {
			const url = String(address?.url ?? address);
			if (!url.includes('openfoodfacts.')) return real(address, init);
			if (url.includes('${DOWN}')) return new Response('Sorry', { status: 502 });
			return Response.json(
				{ status: 'failure', result: { id: 'product_not_found' }, errors: [] },
				{ status: 404 }
			);
		};`
	);
	process.env.NODE_OPTIONS = `--import ${file}`;
}

/** The bars of 13 digits, as 1s and 0s. */
export function bars(digits: string) {
	const L = '0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011';
	const left = L.split(' ');
	const flip = (code: string) => code.replace(/./g, (bit) => (bit === '1' ? '0' : '1'));
	const right = left.map(flip);
	const other = right.map((code) => [...code].reverse().join(''));
	const order = 'LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split(' ');
	const kinds = order[Number(digits[0])];
	const first = [...digits.slice(1, 7)].map(
		(digit, i) => (kinds[i] === 'L' ? left : other)[Number(digit)]
	);
	const second = [...digits.slice(7)].map((digit) => right[Number(digit)]);
	return `101${first.join('')}01010${second.join('')}101`;
}

export interface CameraOptions {
	/** The name of the error that asking for the camera gives. */
	refused?: string;
	torch?: boolean;
	/** The address of a picture to see, in place of a plain packet. Its barcode has to be the one shown. */
	picture?: string;
}

type Pretend = {
	/** The bars in front of the camera. */
	bars: string | null;
	refused?: string;
	/** What the camera's torch is, as the page last set it. */
	lit: boolean;
	/** Has the browser say that the camera is allowed now. */
	allow: () => void;
};
declare global {
	interface Window {
		pretend: Pretend;
	}
}

/** Gives every page opened after this a camera that sees whatever `show` puts in front of it. */
export const pretendCamera = (page: Page, options: CameraOptions = {}) =>
	page.evaluateOnNewDocument(({ refused, torch, picture }: CameraOptions) => {
		const permission = Object.assign(new EventTarget(), { state: refused ? 'denied' : 'granted' });
		const pretend: Pretend = (window.pretend = {
			bars: null,
			refused,
			lit: false,
			allow() {
				pretend.refused = undefined;
				permission.state = 'granted';
				permission.dispatchEvent(new Event('change'));
			}
		});
		navigator.permissions.query = async () => permission as unknown as PermissionStatus;

		navigator.mediaDevices.getUserMedia = async () => {
			if (pretend.refused) throw new DOMException('No', pretend.refused);
			const canvas = document.createElement('canvas');
			const image = new Image();
			if (picture) {
				image.src = picture;
				await image.decode();
			}
			const { naturalWidth: width, naturalHeight: height } = image;
			Object.assign(canvas, picture ? { width, height } : { width: 720, height: 960 });
			const context = canvas.getContext('2d')!;
			const draw = () => {
				context.fillStyle = '#3a3f4c';
				context.fillRect(0, 0, canvas.width, canvas.height);
				if (!pretend.bars) return;
				if (picture) return context.drawImage(image, 0, 0);
				context.fillStyle = '#5e7d6c';
				context.fillRect(60, 120, 600, 720);
				context.fillStyle = '#f7f8fa';
				context.fillRect(130, 350, 460, 260);
				context.fillStyle = '#11131b';
				[...pretend.bars].forEach((bar, i) => {
					if (bar === '1') context.fillRect(170 + i * 4, 380, 4, 200);
				});
			};
			draw();
			const timer = setInterval(draw, 50);
			const stream = canvas.captureStream(20);
			const [track] = stream.getVideoTracks();
			const stop = track.stop.bind(track);
			Object.assign(track, {
				stop() {
					clearInterval(timer);
					pretend.lit = false;
					stop();
				},
				getCapabilities: () => (torch ? { torch: true } : {}),
				getSettings: () => ({ torch: pretend.lit }),
				async applyConstraints({ advanced }: { advanced: { torch: boolean }[] }) {
					pretend.lit = advanced[0].torch;
				}
			});
			return stream;
		};
	}, options);

/** Puts a packet in front of the camera, or takes it away. */
export function show(page: Page, barcode: string | null) {
	const digits = barcode && readBarcode(barcode);
	return page.evaluate(
		(bars) => {
			window.pretend.bars = bars;
		},
		digits && bars(digits)
	);
}
