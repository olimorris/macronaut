import type { CDPSession } from 'puppeteer-core';
import { expect, test, vi } from 'vitest';
import { savedMeals } from '#lib/server/db/schema.ts';
import { setGoal } from '#lib/server/goals/goals.ts';
import { saveMeal } from '#lib/server/meals/index.ts';
import { addReading, addWeight, allWeights, removeWeight } from '#lib/server/weight/weights.ts';
import {
	ago,
	ann,
	db,
	eat,
	eatOften,
	open,
	page,
	press,
	see,
	site,
	startApp,
	text,
	today,
	use
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
startApp();

/** The page of each layout, and its safe areas, from the mockups. */
const LAYOUTS = {
	phone: { width: 390, height: 844, top: 47, bottom: 34 },
	closed: { width: 466, height: 678, right: 84 },
	open: { width: 951, height: 669, right: 84 },
	upright: { width: 669, height: 869, top: 82, bottom: 34 },
	desktop: { width: 1280, height: 800 }
};
type Layout = keyof typeof LAYOUTS;
const NAVIGATION: Record<Layout, string> = {
	phone: '.bottom-bar',
	closed: '.side-column',
	open: '.side-column',
	upright: '.bottom-bar',
	desktop: '.sidebar'
};

/** Folds or unfolds the phone. Not every page has the bottom bar, so some can't wait for it. */
async function fold(session: CDPSession, layout: Layout, wait = true) {
	const { width, height, ...insets } = LAYOUTS[layout];
	// Changing whether it's a phone would load the page again.
	await page.setViewport({ width, height, isMobile: true, hasTouch: true });
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
	// The page sets it just after the size changes.
	await page.waitForFunction(
		(name) => (document.documentElement.dataset.layout ?? '') === name,
		{},
		{ phone: '', closed: 'column', open: 'split', upright: 'upright', desktop: '' }[layout]
	);
	if (wait) await page.waitForSelector(NAVIGATION[layout], { visible: true });
}

/** Where each one that shows is on the screen. */
const boxes = (selector: string) =>
	page.$$eval(selector, (all) =>
		all
			.filter((element) => element.checkVisibility())
			.map((element) => {
				const { top, right, bottom, left, width, height } = element.getBoundingClientRect();
				return { top, right, bottom, left, width, height };
			})
	);

test('each layout has its own navigation, clear of the clock and easy to tap', async () => {
	await use();
	const session = await page.createCDPSession();
	for (const layout of Object.keys(LAYOUTS) as Layout[]) {
		await fold(session, layout);
		const shown = [];
		for (const place of ['.bottom-bar', '.side-column', '.sidebar']) {
			if ((await boxes(place)).length) shown.push(place);
		}
		expect(shown, layout).toEqual([NAVIGATION[layout]]);

		const strip = NAVIGATION[layout] === '.side-column';
		const links = await boxes(`${NAVIGATION[layout]} a`);
		for (const { top, width, height } of links) {
			expect(Math.min(width, height), layout).toBeGreaterThanOrEqual(44);
			if (strip) expect(top, layout).toBeGreaterThanOrEqual(182);
		}
		// Settings is beside the date only where the navigation has no room for it.
		expect(await boxes('header a[aria-label="Settings"]'), layout).toHaveLength(strip ? 1 : 0);
	}
});

test('the side strip shows the app icon between the clock and the buttons, if it fits', async () => {
	await use();
	const session = await page.createCDPSession();
	for (const layout of ['closed', 'open'] as const) {
		await fold(session, layout);
		const { width, height, right } = LAYOUTS[layout];
		const [icon] = await boxes('.side-column .logo svg');
		const links = await boxes('.side-column a');
		expect(icon.top, layout).toBeGreaterThanOrEqual(182);
		expect(icon.top, layout).toBeLessThanOrEqual(182 + 16);
		expect(icon.bottom, layout).toBeLessThan(links[0].top);
		// The strip has a line down its left.
		expect((icon.left + icon.right) / 2, layout).toBeCloseTo(width - (right - 1) / 2, 0);
		expect(links.at(-1)!.bottom, layout).toBe(height - 42);
		expect(
			await page.$eval('.side-column .logo', (logo) => [
				logo.textContent!.trim(),
				logo.querySelector('svg')!.getAttribute('aria-hidden'),
				logo.querySelector('a, button, [tabindex]')
			]),
			layout
		).toEqual(['', 'true', null]);

		// Larger text makes the buttons taller, which leaves no room on a short screen.
		await page.setViewport({ width, height: 500, isMobile: true, hasTouch: true });
		await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
		await vi.waitFor(async () => expect(await boxes('.side-column .logo'), layout).toEqual([]));
		const squeezed = await boxes('.side-column a');
		expect(squeezed, layout).toHaveLength(3);
		expect(squeezed[0].top, layout).toBeGreaterThanOrEqual(182);
		await page.evaluate(() => (document.documentElement.style.fontSize = ''));
	}
});

test('each layout arranges the day as its mockup does', async () => {
	eatOften(ann, 'Flat white');
	await use();
	const session = await page.createCDPSession();
	for (const layout of Object.keys(LAYOUTS) as Layout[]) {
		await fold(session, layout);
		const one = async (selector: string) => {
			const shown = await boxes(selector);
			expect(shown, `${layout} ${selector}`).toHaveLength(1);
			return shown[0];
		};
		const [bowl, macros, more, chart, weight, mark] = [
			await one('.bowl'),
			await one('.macros'),
			await one('details.others'),
			await one('.week'),
			await one('a.weight'),
			await one('.mark button')
		];
		const meals = await boxes('[data-meal]');
		const [first, last] = [meals[0], meals.at(-1)!];

		// Tiles go under the bowl, and bars beside it.
		if (layout === 'phone' || layout === 'desktop') {
			expect(macros.top, layout).toBeGreaterThanOrEqual(bowl.bottom);
		} else {
			expect(macros.left, layout).toBeGreaterThanOrEqual(bowl.right);
		}
		if (layout === 'open') {
			const fold = LAYOUTS.open.width / 2;
			for (const { right } of [macros, more, weight, chart]) expect(right).toBeLessThan(fold);
			for (const { left } of [first, mark]) expect(left).toBeGreaterThan(fold);
			expect(Math.abs(weight.top - more.top)).toBeLessThan(2);
			expect(chart.top).toBeGreaterThanOrEqual(more.bottom);
			expect(mark.top).toBeGreaterThanOrEqual(last.bottom);
		} else if (layout === 'desktop') {
			const column = [bowl, more, chart, weight, mark];
			for (const [index, { left, top }] of column.entries()) {
				expect(left).toBeGreaterThanOrEqual(first.right);
				if (index) expect(top).toBeGreaterThanOrEqual(column[index - 1].bottom);
			}
		} else {
			expect(first.top, layout).toBeGreaterThanOrEqual(more.bottom);
			expect(chart.top, layout).toBeGreaterThanOrEqual(last.bottom);
			expect(weight.top, layout).toBe(chart.top);
			expect(weight.left, layout).toBeGreaterThanOrEqual(chart.right);
			expect(mark.top, layout).toBeGreaterThanOrEqual(chart.bottom);
		}

		const pressable = await boxes('.summary :is(a, button, summary), .mark button');
		for (const { width, height } of pressable) {
			expect(Math.min(width, height), layout).toBeGreaterThanOrEqual(44);
		}
	}
});

test('the + is explained once when Add food is open beside the day', async () => {
	const unknown = { calories: null, protein: null, carbs: null, fat: null, saturatedFat: null };
	const others = { sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null };
	const chutney = { name: 'Chutney', amount: null, amountUnit: null, isEstimate: false };
	db.delete(savedMeals).run();
	saveMeal(db, ann, {
		name: 'Usual',
		// Only some of its calories are known, so it has a +.
		items: [
			{ kind: 'typed', ...chutney, ...unknown, ...others },
			{ kind: 'typed', ...chutney, ...unknown, ...others, name: 'Crackers', calories: 100 }
		]
	});
	await use();
	const session = await page.createCDPSession();
	const explained = async (layout: Layout) => {
		await open('/add');
		await fold(session, layout, false);
		await press('::-p-aria([name="Saved meals"][role="radio"])');
		await see('Chutney');
		return (await text()).match(/\+ means[^.\n]*/g);
	};
	const addFoods = ["+ means a food's calories are unknown, so the total may be higher"];

	// Nothing is logged, so the day has no + to explain.
	expect(await explained('open')).toEqual(addFoods);

	// Its salt and more aren't known.
	eat(ann, today, 'Toast');
	expect(await explained('open')).toEqual(['+ means at least']);
	expect(await explained('phone')).toEqual(addFoods);
	db.delete(savedMeals).run();
});

test('the bowl swaps its number from the keyboard, for now', async () => {
	setGoal(db, ann, today, { calories: 2400, protein: null, carbs: null, fat: null });
	eat(ann, today, 'Toast', 400);
	await use();
	await see('2,000');
	await page.focus('.bowl');
	await page.keyboard.press('Enter');
	await see('kcal eaten of 2,400');
	await page.keyboard.press('Space');
	await see('kcal left of 2,400');
	await page.keyboard.press('Enter');
	await open();
	await see('kcal left of 2,400');
});

test('a message sits above the bottom bar, and clear of the side strip', async () => {
	eatOften(ann, 'Flat white');
	await use();
	await open('/add?meal=breakfast');
	await press('button[aria-label="Add Flat white"]');
	await see('Added Flat white to breakfast');
	await press('header a[aria-label="Close"]');
	await page.waitForSelector('.bottom-bar');
	// Has the focus, so that it stays.
	await page.focus('.message .undo');

	const session = await page.createCDPSession();
	for (const layout of ['phone', 'upright', 'closed', 'open'] as const) {
		await fold(session, layout);
		const [message] = await boxes('.message');
		if (NAVIGATION[layout] === '.bottom-bar') {
			// The round button stands higher than the bar it's in.
			const [button] = await boxes('.bottom-bar .prominent .icon');
			expect(message.bottom, layout).toBeLessThanOrEqual(button.top);
		} else {
			const [strip] = await boxes('.side-column');
			expect(message.right, layout).toBeLessThanOrEqual(strip.left);
		}
		if (layout === 'open') expect(message.left).toBeGreaterThanOrEqual(951 / 2);
	}
});

test('Scan is crossed out and goes nowhere without a connection', async () => {
	await use();
	await site.set('stopped');
	await page.evaluate(() => dispatchEvent(new Event('offline')));
	await see("You're offline");

	const session = await page.createCDPSession();
	for (const layout of ['phone', 'closed'] as const) {
		await fold(session, layout);
		await page.click(`${NAVIGATION[layout]} .scan`);
		expect(new URL(page.url()).pathname, layout).toBe('/');
		const named = await page.$('::-p-aria([name="Scan, needs a connection"][role="link"])');
		expect(named, layout).not.toBeNull();
	}
});

test('folding keeps what was typed, on Add food and on Settings', async () => {
	await use();
	const session = await page.createCDPSession();
	for (const [path, field] of [
		['/add', '.search input'],
		['/settings', 'input[name="calories"]']
	]) {
		await open(path);
		await page.type(field, '123');
		for (const layout of ['closed', 'open', 'upright', 'desktop', 'phone'] as const) {
			await fold(session, layout, NAVIGATION[layout] !== '.bottom-bar');
			expect(await page.$eval(field, (input) => (input as HTMLInputElement).value)).toBe('123');
		}
	}
});

test('folding keeps the amount panel open, with the amount that was typed', async () => {
	eatOften(ann, 'Flat white');
	await use();
	const session = await page.createCDPSession();
	await open('/add?meal=breakfast');
	await press('main li button.words');
	const field = 'dialog[open] .stepper input';
	await page.waitForSelector(field);
	await page.type(field, '5');
	const typed = () => page.$eval(field, (input) => (input as HTMLInputElement).value);
	const before = await typed();
	expect(before).toContain('5');
	for (const layout of ['closed', 'open', 'upright', 'desktop', 'phone'] as const) {
		await fold(session, layout, false);
		expect(await typed(), layout).toBe(before);
	}
});

/** A year of weights, the latest from a scale. */
function weigh() {
	for (const { id } of allWeights(db, ann)) removeWeight(db, ann, id);
	for (const days of [300, 60, 20, 15, 10, 5]) {
		addWeight(db, { userId: ann, kg: 80, day: ago(days), time: '07:05', source: 'typed' });
	}
	addReading(db, { id: 'scale', userId: ann, kg: 78.123456, day: today, time: '00:00' });
}

test('on Weight, nothing is hidden by the navigation, the button or the message', async () => {
	weigh();
	await use();
	// Deleting on the weight's own page goes back to Weight, which has the message.
	await open('/weight/scale');
	const session = await page.createCDPSession();
	await press('button.delete');
	await see('Deleted 78.1 kg');
	// Has the focus, so that it stays.
	await page.focus('.message .undo');

	for (const layout of ['phone', 'upright', 'closed', 'open'] as const) {
		await fold(session, layout);
		// Closed and open have the same navigation, so that can't say when the new layout is there.
		await page.waitForFunction(
			(name) => (document.documentElement.dataset.layout ?? 'phone') === name,
			{},
			{ phone: 'phone', upright: 'upright', closed: 'column', open: 'split' }[layout]
		);
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
		const [button] = await boxes('.add button');
		const [message] = await boxes('.message');
		const rows = await boxes('li');
		expect(rows.at(-1)!.bottom, layout).toBeLessThanOrEqual(button.top);
		expect(message.bottom, layout).toBeLessThanOrEqual(button.top);
		if (NAVIGATION[layout] === '.bottom-bar') {
			const [add] = await boxes('.bottom-bar .prominent .icon');
			expect(button.bottom, layout).toBeLessThanOrEqual(add.top);
		} else {
			const [strip] = await boxes('.side-column');
			expect(button.right, layout).toBeLessThanOrEqual(strip.left);
		}
		expect(await boxes('aside'), layout).toEqual([]);
	}

	await press('.message .undo');
	await vi.waitFor(() =>
		expect(allWeights(db, ann)[0]).toMatchObject({ id: 'scale', kg: 78.123456, source: 'device' })
	);
});

test('on Weight, a range changes the chart and not the history', async () => {
	weigh();
	await use();
	await open('/weight');
	const charted = () => page.$$eval('table tbody tr', (rows) => rows.length);
	const listed = () => page.$$eval('li a', (rows) => rows.length);
	expect(await page.$eval('input[value="month"]', (input) => input.matches(':checked'))).toBe(true);

	for (const [range, days] of [
		['month', 5],
		['quarter', 6],
		['year', 7],
		['all', 7]
	] as const) {
		await press(`input[value="${range}"]`);
		await vi.waitFor(async () => expect(await charted(), range).toBe(days));
		expect(await listed(), range).toBe(7);
	}
});

test('on a desktop, the form starts again on the weight just saved', async () => {
	weigh();
	await use();
	await page.setViewport(LAYOUTS.desktop);
	await open('/weight');
	const amount = () => page.$eval('aside input[name="weight"]', (input) => input.value);
	expect(await amount()).toBe('78.1');

	await press('aside button[aria-label="More"]');
	await press('aside button[aria-label="More"]');
	expect(await amount()).toBe('78.3');
	await press('aside button[type="submit"]');
	await see('Weight saved.');
	expect(await text()).toContain('78.3 kg');
	expect(await amount()).toBe('78.3');

	// Untouched since the save, so it follows the latest weight.
	await press('li a');
	await press('dialog button.delete');
	await vi.waitFor(async () => expect(await amount()).toBe('78.1'));
});

test('the day and time sit side by side, sized by the app and not by the browser', async () => {
	weigh();
	await use();
	const session = await page.createCDPSession();
	for (const size of [LAYOUTS.closed, { width: 375, height: 667, right: 0 }]) {
		await page.setViewport({ ...size, isMobile: true, hasTouch: true });
		await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { right: size.right } });
		for (const opener of ['.add button', 'li a']) {
			await open('/weight');
			await press(opener);
			await page.waitForSelector('dialog input[name="time"]', { visible: true });
			const [day] = await boxes('dialog input[name="day"]');
			const [time] = await boxes('dialog input[name="time"]');
			const [save] = await boxes('dialog button[type="submit"]');
			expect(day.right, opener).toBeLessThan(time.left);
			expect(time.right, opener).toBeCloseTo(save.right, 0);
			// iOS makes its own date and time boxes too wide, which Chrome can't show.
			const looks = await page.$$eval('dialog :is([name="day"], [name="time"])', (inputs) =>
				inputs.map((input) => getComputedStyle(input).appearance)
			);
			expect(looks, opener).toEqual(['none', 'none']);
		}
	}
});
