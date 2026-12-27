import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import Bowl from './Bowl.svelte';
import Button from './Button.svelte';
import { dayLabel } from './format.ts';
import MacroBar from './MacroBar.svelte';
import WeekChart from './WeekChart.svelte';

/** The text a person would see, without tags or Svelte's markers. */
const text = (html: string) =>
	html
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

describe('bowl', () => {
	type Props = { eaten: number; target?: number | null; showEaten?: boolean; incomplete?: boolean };
	const bowl = (props: Props) => render(Bowl, { props: { target: 2400, ...props } }).body;
	const label = (body: string) => /aria-label="([^"]*)"/.exec(body)![1];
	/** How far a part of the bowl is drawn, of the 370.7 there is. */
	const drawn = (body: string, part: 'filled' | 'over') =>
		Number(new RegExp(`data-${part}[^>]*stroke-dasharray="([\\d.]+)`).exec(body)?.[1] ?? 0);

	test('shows the calories left, and fills by the share eaten', () => {
		const body = bowl({ eaten: 600 });

		expect(text(body)).toBe('1,800 kcal left of 2,400');
		expect(label(body)).toBe('1,800 kcal left of 2,400. Show calories eaten');
		expect(drawn(body, 'filled')).toBeCloseTo(370.7 / 4, 0);
		expect(drawn(body, 'over')).toBe(0);
	});

	test('can show the calories eaten instead', () => {
		const body = bowl({ eaten: 1331, showEaten: true });

		expect(text(body)).toBe('1,331 kcal eaten of 2,400');
		expect(label(body)).toBe('1,331 kcal eaten of 2,400. Show calories left');
	});

	test.each([
		[false, '240 kcal over 2,400', 'eaten'],
		[true, '2,640 kcal eaten, 240 over', 'over']
	])(
		'over the target, it is full, striped by the share over, and says so',
		(eaten, says, other) => {
			const body = bowl({ eaten: 2640, showEaten: eaten });

			expect(text(body)).toBe(says);
			expect(label(body)).toBe(`${says}. Show calories ${other}`);
			expect(drawn(body, 'filled')).toBeCloseTo(370.7, 1);
			expect(drawn(body, 'over')).toBeCloseTo(37.1, 1);
		}
	);

	test('is full with no stripes at exactly the target, and never striped past its start', () => {
		const exact = bowl({ eaten: 2400 });

		expect(text(exact)).toBe('0 kcal left of 2,400');
		expect(drawn(exact, 'over')).toBe(0);
		expect(drawn(bowl({ eaten: 9000 }), 'over')).toBeCloseTo(370.7, 1);
	});

	test.each([
		[{ eaten: 1617 }, '783 kcal left at most'],
		[{ eaten: 1617, showEaten: true }, '1,617 kcal eaten at least'],
		[{ eaten: 2640 }, '240 kcal over at least'],
		[{ eaten: 2640, showEaten: true }, '2,640 kcal eaten at least, 240 over'],
		[{ eaten: 0, target: null }, '0 kcal eaten at least']
	])('with unknown calories, says which way it could be out', (props, says) => {
		const body = bowl({ ...props, incomplete: true });

		expect(text(body)).toBe(says);
		expect(label(body)).toContain(says);
	});

	test('with no target, only shows the calories eaten, and there is nothing to press', () => {
		const body = bowl({ eaten: 1331, target: null });

		expect(text(body)).toBe('1,331 kcal eaten');
		expect(drawn(body, 'filled')).toBe(0);
		expect(body).not.toContain('<button');
	});
});

describe('macro', () => {
	const macro = (amount: number, props: { target?: number | null; incomplete?: boolean } = {}) =>
		render(MacroBar, {
			props: { name: 'Protein', amount, target: 150, colour: 'protein', ...props }
		}).body;

	test('fills to the share of the target eaten', () => {
		const body = macro(85);

		expect(body).toContain('width: 57%');
		expect(body).toContain('var(--color-protein)');
		expect(text(body)).toBe('Protein 85 / of 150 g');
		expect(body).not.toMatch(/class="fill over/);
	});

	test('over the target, it is full and striped, and says by how much', () => {
		const body = macro(200);

		expect(body).toContain('width: 100%');
		expect(body).toMatch(/class="fill over/);
		expect(text(body)).toBe('Protein 200 / of 150 g 50 g over');
	});

	test('with unknown values, has a + that is read out as "or more"', () => {
		const body = macro(85, { incomplete: true });

		expect(text(body)).toBe('Protein 85 + or more / of 150 g');
		expect(body).toMatch(/<span aria-hidden="true">\+<\/span>/);
	});

	test('with no target, there is no bar', () => {
		const body = macro(85, { target: null });

		expect(text(body)).toBe('Protein 85 g');
		expect(body).not.toContain('track');
	});
});

test('the chart says which days are missing calories, and marks them by their letter', () => {
	const days = Array.from({ length: 7 }, (_, index) => ({
		day: `2026-12-${20 + index}`,
		calories: 1000 + index,
		incomplete: index === 1 || index === 6
	}));
	const { body } = render(WeekChart, {
		props: { days, average: { calories: 1003, incomplete: true } }
	});

	expect(body).toContain('Sunday 1,000, Monday at least 1,001, Tuesday 1,002');
	expect(body).toContain('Today so far at least 1,006"');
	expect(text(body)).toBe('Last 7 days Avg Average 1,003 + or more kcal S M + T W T F S +');
});

test.each([
	['2026-12-26', 'Today, 26 Dec'],
	['2026-12-25', 'Fri, 25 Dec'],
	['2025-12-31', 'Wed, 31 Dec 2025']
])('%s is called "%s"', (day, label) => {
	expect(dayLabel(day, '2026-12-26')).toBe(label);
});

test('a round button names itself, and is a link when given an address', () => {
	const children = createRawSnippet(() => ({ render: () => '<svg></svg>' }));
	const { body } = render(Button, {
		props: { variant: 'round', label: 'Settings', href: '/settings', children }
	});

	expect(body).toMatch(/<a [^>]*href="\/settings"/);
	expect(body).toContain('aria-label="Settings"');
});
