import { beforeEach, describe, expect, test, vi } from 'vitest';
import { setGoal } from '#lib/server/goals/goals.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import { ann, db, open, page, see, startApp, today, use } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

/** Logs a food at breakfast, with 888 g of each macro unless told otherwise. */
function log(name: string, values: Partial<Parameters<typeof addLogEntry>[1]> = {}) {
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId: ann,
		day: today,
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name,
		calories: 100,
		protein: 888,
		carbs: 888,
		fat: 888,
		...values
	});
}

/** Opens Today at a width, and waits until it's laid out for it. */
async function show(width: number) {
	await page.setViewport({ width, height: 900, isMobile: width < 768, hasTouch: width < 768 });
	await open();
	await see('Breakfast');
	await page.evaluate(() => document.fonts.ready);
}

describe('the macro tiles', () => {
	beforeEach(async () => {
		// The widest there is to fit: three digits each, and a +.
		setGoal(db, ann, today, { calories: 2000, protein: 888, carbs: 888, fat: 888 });
		log('Toast');
		log('Crisps', { protein: null, carbs: null, fat: null });
		await use();
	});

	test.each([375, 768, 1080, 1440])(
		'keep an amount and its target on one line, %i px wide',
		async (width) => {
			await show(width);

			const tiles = await page.$$eval('.macro', (all) =>
				all.map((tile) => {
					const amount = tile.querySelector('b')!;
					const target = tile.querySelector('.out-of')!;
					const style = getComputedStyle(tile);
					const box = tile.getBoundingClientRect();
					const [first, last] = [amount, target].map((part) => part.getBoundingClientRect());
					return {
						words: tile.querySelector<HTMLElement>('.value')!.textContent!.replace(/\s+/g, ' '),
						oneLine: last.top < first.bottom && last.left >= first.right,
						spare: box.right - parseFloat(style.paddingRight) - last.right,
						sizes: [amount, target].map((part) => parseFloat(getComputedStyle(part).fontSize))
					};
				})
			);

			expect(tiles).toHaveLength(3);
			for (const tile of tiles) {
				expect(tile.words).toContain('888+');
				expect(tile.oneLine, `${tile.words} on one line`).toBe(true);
				expect(tile.spare, `${tile.words} fits`).toBeGreaterThanOrEqual(0);
				expect(tile.sizes).toEqual(tiles[0].sizes);
				expect(tile.sizes[1]).toBeGreaterThanOrEqual(12);
			}
		}
	);
});

describe('a food added by AI', () => {
	const LONG = 'Slow cooked beef and ale stew with buttery mashed potato and greens '.repeat(2);

	beforeEach(async () => {
		log('Toast');
		log('Eggs', { addedBy: 'ai' });
		log(LONG, { addedBy: 'ai', isEstimate: true });
		await use();
	});

	test.each([
		['the phone list', 375, 'a.food'],
		['the table', 1080, 'tr.row'],
		['the table', 1440, 'tr.row']
	])('has a sparkle beside its name in %s, %i px wide', async (_, width, row) => {
		await show(width);

		const foods = await page.$$eval(`[data-meal="breakfast"] ${row}`, (all) =>
			all.map((food) => {
				const name = food.querySelector('.name')!.getBoundingClientRect();
				const icon = food.querySelector('.ai svg')?.getBoundingClientRect();
				return {
					height: food.getBoundingClientRect().height,
					icon: icon && {
						title: food.querySelector('.ai')!.getAttribute('title'),
						beside: icon.left >= name.right && icon.top < name.bottom && icon.bottom > name.top,
						shown: icon.width >= 16 && icon.right <= food.getBoundingClientRect().right
					}
				};
			})
		);

		const beside = { title: 'Added by AI', beside: true, shown: true };
		const [toast, eggs, stew] = foods;
		expect(foods.map((food) => food.icon)).toEqual([undefined, beside, beside]);
		if (row === 'tr.row') expect(eggs.height).toBe(toast.height);
		// A long name is cut, so it makes its row no taller.
		expect(stew.height).toBe(toast.height);
		// The words are only for screen readers.
		const words = await page.$eval('[data-meal="breakfast"] .ai .visually-hidden', (hidden) => ({
			text: hidden.textContent,
			width: hidden.getBoundingClientRect().width
		}));
		expect(words.text).toBe('Added by AI');
		expect(words.width).toBeLessThanOrEqual(1);
	});

	test.each([
		['under it in the phone list', 375, 'a.food'],
		['beside it in the table', 1080, 'tr.row'],
		['beside it in the table', 1440, 'tr.row']
	])('has "Estimate" after a short name, %s, %i px wide', async (_, width, row) => {
		log('Rice', { meal: 'lunch', addedBy: 'ai', isEstimate: true });
		await show(width);

		const { name, icon, tag } = await page.$eval(`[data-meal="lunch"] ${row}`, (food) => {
			const box = (part: string) => food.querySelector(part)!.getBoundingClientRect().toJSON();
			return {
				name: box('.name'),
				icon: box('.ai'),
				tag: {
					...box('.details > *'),
					words: food.querySelector('.details > *')!.textContent!.trim()
				}
			};
		});

		expect(tag.words).toBe('Estimate');
		if (row === 'tr.row') {
			// On the name's line, after the sparkle.
			expect(tag.left).toBeGreaterThanOrEqual(icon.right);
			expect(tag.top).toBeLessThan(name.bottom);
			expect(tag.bottom).toBeGreaterThan(name.top);
		} else {
			expect(tag.top).toBeGreaterThanOrEqual(name.bottom);
			expect(tag.left).toBeCloseTo(name.left, 0);
		}
	});
});
