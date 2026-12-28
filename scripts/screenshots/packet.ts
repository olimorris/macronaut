/** A made-up packet of the food that the scan screenshots find, drawn for the pretend camera. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from 'puppeteer-core';
import { bars } from '../../src/routes/scan/testing.ts';
import { BARCODE } from './data.ts';

/** The camera's picture. */
const PICTURE = { width: 1080, height: 1440 };

/** The packet's own size, and the middle of its barcode. */
const PACKET = { width: 1000, height: 830, x: 500, y: 570 };
/** Where the scan frame's middle falls in the camera's picture, with the sheet open. */
const FRAME = { x: 540, y: 806 };

const FONTS = join(import.meta.dirname, '../../node_modules/@fontsource-variable/dm-sans/files');
const font = readFileSync(join(FONTS, 'dm-sans-latin-wght-normal.woff2')).toString('base64');

/** Numbers from 0 to 1 that look random, and are the same every time. */
function scatter(seed: number) {
	return () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
}

/** An oat biscuit with chocolate over it, 200 across. */
function biscuit(x: number, y: number, size: number, turn: number) {
	const next = scatter(turn * 31 + 7);
	const edge = Array.from({ length: 72 }, (_, i) => {
		const angle = (i / 72) * 2 * Math.PI;
		const reach = 97 + next() * 3;
		return `${(Math.cos(angle) * reach).toFixed(1)},${(Math.sin(angle) * reach).toFixed(1)}`;
	});
	const oats = Array.from({ length: 46 }, () => {
		const angle = next() * 2 * Math.PI;
		const out = Math.sqrt(next()) * 84;
		const [cx, cy] = [Math.cos(angle) * out, Math.sin(angle) * out];
		const colour = ['#f0cf97', '#e7bd7c', '#b97f3f'][Math.floor(next() * 3)];
		return `<ellipse rx="8" ry="4.5" fill="${colour}"
			transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${Math.round(next() * 180)})"/>`;
	});
	return `<g transform="translate(${x} ${y}) scale(${size / 200}) rotate(${turn})">
		<polygon points="${edge.join(' ')}" fill="#d19a55" stroke="#b0763a" stroke-width="5"
			stroke-linejoin="round"/>
		${oats.join('')}
		<path d="M-78-46Q-20-84 40-78M-88-10Q-10-64 76-48M-86 26Q0-30 90-12M-70 58Q10 4 86 26M-34 84Q30 40 68 60"
			fill="none" stroke="#4a2415" stroke-width="13" stroke-linecap="round"/>
		<path d="M-60-54Q-14-78 30-78M-66-22Q-6-60 58-50M-64 14Q0-24 72-14"
			fill="none" stroke="#8a5238" stroke-width="3" stroke-linecap="round"/>
	</g>`;
}

/** The barcode on its white label, around 0, 0. Its digits are where shops' ones are. */
function label() {
	const [module, tall] = [3.6, 158];
	const start = (-95 * module) / 2;
	const top = -96;
	const lines = [...bars(BARCODE)].map((bar, i) => {
		// The bars at the ends and in the middle reach down between the digits.
		const guard = i < 3 || i > 91 || (i > 44 && i < 50);
		const height = guard ? tall + 14 : tall;
		return bar === '1'
			? `<rect x="${start + i * module}" y="${top}" width="${module}" height="${height}"/>`
			: '';
	});
	const digit = (value: string, middle: number) =>
		`<text x="${start + middle * module}" y="${top + tall + 31}">${value}</text>`;
	const digits = [...BARCODE].map((value, i) =>
		digit(value, i === 0 ? -6 : i < 7 ? 6.5 + (i - 1) * 7 : 53.5 + (i - 7) * 7)
	);
	return `<rect x="-212" y="-114" width="424" height="228" rx="10" fill="#fffdf8"/>
		<g fill="#17110e">${lines.join('')}</g>
		<g fill="#17110e" font-size="32" font-weight="500" text-anchor="middle">${digits.join('')}</g>`;
}

/** What the sheet says too. */
const NUTRITION = [
	['Energy', '480 kcal'],
	['Fat', '22 g'],
	['Carbs', '62 g'],
	['Protein', '7 g']
];

function packet() {
	const { width, height, x, y } = PACKET;
	// The sealed ends of the wrapper, cut in a zigzag.
	const teeth = (edge: number, out: number) =>
		Array.from({ length: 42 }, (_, i) => {
			const across = (i / 41) * width;
			return `${across.toFixed(1)},${i % 2 ? edge + out : edge}`;
		});
	const outline = [...teeth(0, 12), ...teeth(height, -12).reverse()].join(' ');
	const crimps = (from: number) =>
		[0, 9, 18, 27]
			.map((down) => `<path d="M0 ${from + down}H${width}" stroke="#0003" stroke-width="3"/>`)
			.join('');
	const rows = NUTRITION.map(
		([name, value], i) => `<path d="M30 ${494 + i * 38}H212" stroke="#f6e3c155" stroke-width="2"/>
			<text x="30" y="${522 + i * 38}">${name}</text>
			<text x="212" y="${522 + i * 38}" text-anchor="end" font-weight="700">${value}</text>`
	);
	return `<clipPath id="wrapper"><polygon points="${outline}"/></clipPath>
	<g clip-path="url(#wrapper)">
		<rect width="${width}" height="${height}" fill="#6b3420"/>
		<path d="M0 0H${width}V350Q${x} 440 0 350Z" fill="#f3b04b"/>
		<path d="M0 350Q${x} 440 ${width} 350" fill="none" stroke="#fbe6bf" stroke-width="12"/>
		${biscuit(70, 268, 250, 20)}${biscuit(945, 250, 250, 100)}${biscuit(880, 378, 170, 200)}
		<g text-anchor="middle" font-weight="800" fill="#4a2010" letter-spacing="-2">
			<text x="${x}" y="214" font-size="98">Chocolate</text>
			<text x="${x}" y="310" font-size="98">oat biscuits</text>
		</g>
		<g fill="#f6e3c1" font-size="23">
			<text x="30" y="476" font-size="27" font-weight="700">Per 100 g</text>${rows.join('')}
			<g text-anchor="middle">
				<text x="870" y="556" font-size="66" font-weight="800">12</text>
				<text x="870" y="590" font-size="28">biscuits</text>
				<text x="870" y="650" font-size="40" font-weight="700">300 g</text>
			</g>
		</g>
		<g transform="translate(${x} ${y})">${label()}</g>
		<rect width="${width}" height="${height}" fill="url(#shine)"/>
		${crimps(20)}${crimps(height - 47)}
	</g>`;
}

const page = (behind: string, zoom: number, turn: number, front = '') => `
	<style>
		body { margin: 0; font-family: Packet; }
		svg { display: block; }
	</style>
	<svg width="${PICTURE.width}" height="${PICTURE.height}">
		<defs>
			<linearGradient id="shine">
				<stop offset="0" stop-color="#000" stop-opacity=".38"/>
				<stop offset=".07" stop-color="#fff" stop-opacity=".16"/>
				<stop offset=".16" stop-color="#fff" stop-opacity="0"/>
				<stop offset=".86" stop-color="#000" stop-opacity="0"/>
				<stop offset=".94" stop-color="#fff" stop-opacity=".12"/>
				<stop offset="1" stop-color="#000" stop-opacity=".42"/>
			</linearGradient>
			<filter id="grain" x="0" y="0" width="100%" height="100%">
				<feTurbulence type="fractalNoise" baseFrequency=".11 .004" numOctaves="4" seed="8"/>
				<feColorMatrix values="0 0 0 0 .36  0 0 0 0 .2  0 0 0 0 .08  1.5 0 0 0 -.5"/>
			</filter>
			<filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
				<feGaussianBlur stdDeviation="22"/>
			</filter>
			<radialGradient id="light" cx=".4" cy=".35" r=".8">
				<stop offset=".3" stop-color="#fff" stop-opacity=".1"/>
				<stop offset="1" stop-color="#1a0c04" stop-opacity=".45"/>
			</radialGradient>
		</defs>
		${behind}
		<g transform="translate(${FRAME.x} ${FRAME.y}) rotate(${turn}) scale(${zoom})
			translate(${-PACKET.x} ${-PACKET.y})">
			<rect x="6" y="26" width="${PACKET.width}" height="${PACKET.height}" fill="#1a0c04"
				opacity=".6" filter="url(#soft)"/>
			${packet()}
		</g>
		${front}
		<rect width="100%" height="100%" fill="url(#light)"/>
	</svg>`;

/** Oak boards, from above. */
const boards = `<rect width="100%" height="100%" fill="#c99a66"/>
	${[-60, 190, 440, 690, 940]
		.map(
			(x, i) => `<rect x="${x}" width="248" height="100%" fill="${i % 2 ? '#d3a672' : '#c08f5b'}"/>
			<rect x="${x + 247}" width="3" height="100%" fill="#6f4522"/>`
		)
		.join('')}
	<rect width="100%" height="100%" filter="url(#grain)" opacity=".7"/>`;

const mug = `<g transform="translate(935 175)">
	<ellipse cx="14" cy="26" rx="150" ry="146" fill="#1a0c04" opacity=".5" filter="url(#soft)"/>
	<rect x="-225" y="-24" width="110" height="48" rx="24" fill="#e4ebe6" transform="rotate(-35)"/>
	<circle r="142" fill="#f1f5f1"/><circle r="124" fill="#c9d4cc"/>
	<circle r="118" fill="#8d5a35"/><circle r="104" fill="#b98353"/>
	<path d="M-60 20Q-40-60 30-50T60 30Q10 70-20 20" fill="none" stroke="#e8c9a0" stroke-width="13"
		stroke-linecap="round"/>
</g>`;

/** Near enough that the packet fills the picture. */
export const closeUp = page(boards, 1.45, -2);

/** All of the packet, on a kitchen worktop. */
export const worktop = page(boards + mug, 0.9, -3);

/** Draws one of these, and gives the picture's address. */
export async function draw(chrome: Browser, picture: string) {
	const page = await chrome.newPage();
	await page.setViewport(PICTURE);
	await page.setContent(picture);
	// Chrome fails now and then to load it from an address in the page's own styles.
	await page.evaluate(async (font) => {
		const bytes = Uint8Array.from(atob(font), (letter) => letter.charCodeAt(0));
		const face = new FontFace('Packet', bytes, { weight: '100 1000' });
		document.fonts.add(await face.load());
	}, font);
	const image = await page.screenshot({ encoding: 'base64' });
	await page.close();
	return `data:image/png;base64,${image}`;
}
