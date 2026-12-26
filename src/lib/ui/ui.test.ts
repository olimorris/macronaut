import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import BottomBar from './BottomBar.svelte';
import Button from './Button.svelte';
import CalorieRing from './CalorieRing.svelte';
import MacroBar from './MacroBar.svelte';
import { links as appLinks, type NavLink } from './navigation';
import Sidebar from './Sidebar.svelte';

/** The text a person would see, without tags or Svelte's markers. */
const text = (html: string) =>
	html
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

describe('calorie ring', () => {
	const ring = (props: { eaten: number; showEaten?: boolean; size?: 'desktop' }) =>
		render(CalorieRing, { props: { target: 2400, ...props } }).body;

	test('shows the calories left, and draws the share eaten', () => {
		const body = ring({ eaten: 1331 });

		expect(text(body)).toBe('1,069 kcal left');
		expect(body).toContain('aria-label="1,069 kcal left. Show calories eaten"');
		expect(body).toContain('stroke-dasharray="271.8 490.1"');
		expect(body).toContain('cx="63.8" cy="163.5"');
	});

	test('can show the calories eaten instead', () => {
		const body = ring({ eaten: 1331, showEaten: true, size: 'desktop' });

		expect(text(body)).toBe('1,331 kcal eaten 1,069 left of 2,400');
		expect(body).toContain('aria-label="1,331 kcal eaten. Show calories left"');
	});

	test('says how far over the target someone is, with a full ring', () => {
		const body = ring({ eaten: 2531 });

		expect(text(body)).toBe('131 kcal over');
		expect(body).toContain('stroke-dasharray="490.1 490.1"');
	});
});

describe('macro bar', () => {
	const bar = (amount: number) =>
		render(MacroBar, { props: { name: 'Protein', amount, target: 150, colour: 'protein' } }).body;

	test('fills to the share of the target eaten', () => {
		const body = bar(85);

		expect(body).toContain('width: 57%');
		expect(body).toContain('var(--color-protein)');
		expect(body).toContain('aria-valuetext="85 of 150 g"');
		expect(text(body)).toBe('Protein 85 / 150 g');
	});

	test('stops at full, and still says the real amount', () => {
		const body = bar(180);

		expect(body).toContain('width: 100%');
		expect(body).toContain('aria-valuetext="180 of 150 g"');
	});
});

describe('navigation', () => {
	// Pages that don't exist yet, standing in for later tasks' entries.
	const later = (path: string) => path as NavLink['href'];
	const links: NavLink[] = [
		{ href: '/', label: 'Today', places: ['sidebar', 'bottom-bar'] },
		{ href: later('/add-food'), label: 'Add food', places: ['bottom-bar'], prominent: true },
		{ href: '/settings', label: 'Settings', places: ['sidebar'] }
	];

	test('each link shows only where its entry says', () => {
		const sidebar = text(render(Sidebar, { props: { links, current: '/' } }).body);
		const bottomBar = text(render(BottomBar, { props: { links, current: '/' } }).body);

		expect(sidebar).toBe('Macronaut Today Settings');
		expect(bottomBar).toBe('Today Add food');
	});

	test('Foods, Recipes and Weight are in the sidebar after Today, and not in the bottom bar', () => {
		const props = { links: appLinks, current: '/settings' };
		const sidebar = text(render(Sidebar, { props }).body);
		const bottomBar = text(render(BottomBar, { props }).body);

		expect(sidebar).toBe('Macronaut Today Foods Recipes Weight Settings');
		expect(bottomBar).toBe('Today Add food');
	});

	test('only the current page is marked', () => {
		const { body } = render(Sidebar, { props: { links, current: '/settings' } });

		expect(body.match(/aria-current="page"/g)).toHaveLength(1);
		expect(body).toMatch(/href="\/settings" aria-current="page"/);
	});
});

test('a round button names itself, and is a link when given an address', () => {
	const children = createRawSnippet(() => ({ render: () => '<svg></svg>' }));
	const { body } = render(Button, {
		props: { variant: 'round', label: 'Settings', href: '/settings', children }
	});

	expect(body).toMatch(/<a [^>]*href="\/settings"/);
	expect(body).toContain('aria-label="Settings"');
});
