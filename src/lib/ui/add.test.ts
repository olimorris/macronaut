import type { ActionResult } from '$app/forms';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AmountPanel from './AmountPanel.svelte';
import { latestOnly } from './latest.ts';
import { less, more } from './portion.ts';
import { makeSender, type Post } from './sender.ts';

const success = { type: 'success', status: 204, location: '/add' } as ActionResult;

describe('sending an add', () => {
	let made = 0;
	const newId = () => `id-${++made}`;
	const sent: string[][] = [];
	const lost = new Error('Connection lost');

	/** Answers each request in turn, then succeeds. An error stands for a lost connection. */
	const server = (...answers: (ActionResult | Error)[]): Post => {
		return async (_, body) => {
			sent.push(body.getAll('id').map(String));
			const answer = answers.shift() ?? success;
			if (answer instanceof Error) throw answer;
			return answer;
		};
	};

	beforeEach(() => {
		made = 0;
		sent.length = 0;
	});

	test('a retry sends the same IDs', async () => {
		const send = makeSender(server(lost), { newId, wait: 0 });

		expect(await send('copy', [['from', 'a']], 2)).toEqual({ ok: true, ids: ['id-1', 'id-2'] });
		expect(sent).toEqual([
			['id-1', 'id-2'],
			['id-1', 'id-2']
		]);
	});

	test('so does pressing the button again after every try fails', async () => {
		const send = makeSender(server(lost, lost, lost), { newId, wait: 0 });

		expect(await send('add', [['foodId', '1']], 1)).toMatchObject({ ok: false });
		expect(await send('add', [['foodId', '1']], 1)).toMatchObject({ ok: true, ids: ['id-1'] });
	});

	test('once it is saved, the same food again is a new entry', async () => {
		const send = makeSender(server(), { newId, wait: 0 });

		await send('add', [['foodId', '1']], 1);
		await send('add', [['foodId', '1']], 1);

		expect(sent).toEqual([['id-1'], ['id-2']]);
	});
});

describe('searching as text is typed', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('an older answer that arrives late is dropped', async () => {
		const answers = new Map<string, (result: string) => void>();
		const shown: unknown[] = [];
		const search = latestOnly<string>(
			(query) => new Promise((answer) => answers.set(query, answer)),
			(answer) => shown.push(answer?.result)
		);

		search('ri');
		await vi.advanceTimersByTimeAsync(200);
		search('rice');
		await vi.advanceTimersByTimeAsync(200);
		answers.get('rice')!('for rice');
		answers.get('ri')!('for ri');
		await vi.runAllTimersAsync();

		expect(shown).toEqual(['for rice']);
	});
});

test('the amount panel shows the values for the amount, and unknown ones as unknown', () => {
	const food = {
		source: 'off',
		id: 1,
		name: 'Baked beans',
		per: 'g' as const,
		calories: 74,
		protein: 4.5,
		carbs: 13,
		fat: null,
		saturatedFat: null,
		sugar: null,
		fibre: null,
		salt: null,
		portions: [{ name: 'Half can', multiplier: 2 }]
	};

	const { body } = render(AmountPanel, {
		props: { food, meal: 'dinner', onadd: async () => {} }
	});
	const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

	expect(text).toContain('74 kcal per 100 g, from Open Food Facts');
	expect(body).toContain('value="200"');
	expect(text).toMatch(/kcal 148 Protein 9 g Carbs 26 g Fat Unknown/);
	expect(text).toContain('Add to dinner');
});

test('less and more step in tens, and never reach zero', () => {
	expect([less(200), less(185), less(10), more(200), more(185)]).toEqual([190, 180, 10, 210, 190]);
});
