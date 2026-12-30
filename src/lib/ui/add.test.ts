import type { ActionResult } from '$app/forms';
import { goto } from '$app/navigation';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { connection } from '#lib/offline/connection.svelte.ts';
import AddFood from './AddFood.svelte';
import AmountPanel from './AmountPanel.svelte';
import { latestOnly } from './latest.ts';
import { addToLog, notice, undoAdded, undoLastChange } from './log.svelte.ts';
import Notice from './Notice.svelte';
import { less, more } from './portion.ts';
import { makeSender, type Post } from './sender.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));
// The real one needs a running app to read an answer's data.
vi.mock('$app/forms', () => ({ deserialize: JSON.parse }));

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

describe('the notice after an add', () => {
	const day = '2026-12-26';
	const add = () => addToLog({ action: 'add', day, meal: 'dinner', what: 'Rice' });
	const answer = (result: object) =>
		vi.stubGlobal('fetch', async () => new Response(JSON.stringify(result)));
	const saved = { type: 'success', status: 204 };
	const refused = { type: 'failure', status: 400, data: { message: 'Not saved' } };
	const shown = () => render(Notice, { props: { day } }).body;

	beforeEach(() => {
		notice.lastChange = null;
		notice.problem = null;
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	test("a failed add doesn't offer to undo the one before it", async () => {
		answer(saved);
		await add();
		expect(shown()).toContain('Undo');

		answer(refused);
		await add();

		expect(shown()).toContain('Not saved');
		expect(shown()).not.toContain('Undo');
	});

	test('undoing an earlier add leaves the offer to undo the last one', async () => {
		answer(saved);
		const first = (await add())!;
		await add();

		expect(await undoAdded(first, '1')).toBeNull();

		expect(shown()).toContain('>Undo</button>');
	});

	test('once an add is undone from elsewhere, it is not offered again', async () => {
		answer(saved);
		const ids = (await add())!;

		await undoAdded(ids, '1');

		expect(shown()).not.toContain('Undo');
	});

	test('a removal that is refused says why, and can still be undone', async () => {
		answer(saved);
		const ids = (await add())!;
		answer(refused);

		expect(await undoAdded(ids, '1')).toBe('Not saved');
		expect(shown()).toContain('>Undo</button>');
	});

	test('an undo with no answer can be tried again', async () => {
		answer(saved);
		await add();
		vi.stubGlobal('fetch', async () => {
			throw new Error('Connection lost');
		});
		await undoLastChange();

		expect(shown()).toContain("Couldn't undo. Check your connection, then try again.");
		// Undo is offered once the connection is back.
		connection.offline = false;
		expect(shown()).toContain('>Undo</button>');
	});

	test('an undo that is refused says why', async () => {
		answer(saved);
		await add();
		answer(refused);
		await undoLastChange();

		expect(shown()).toContain('Not saved');
		expect(shown()).toContain('>Undo</button>');
	});

	test('an undo after being signed out goes to sign in', async () => {
		answer(saved);
		await add();
		answer({ type: 'redirect', status: 303, location: '/login' });
		await undoLastChange();

		expect(goto).toHaveBeenCalledWith('/login');
		// The sign-in page shows the notice too, with no day.
		expect(render(Notice).body).not.toContain("Couldn't undo");
	});
});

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
	alcohol: null,
	caffeine: null,
	portions: [{ name: 'Half can', multiplier: 2 }]
};

test('the brand is in front of the name in "Often at" and the amount panel', () => {
	const branded = { ...food, brand: 'Heinz' };
	const often = { breakfast: [], lunch: [], snacks: [], dinner: [{ food: branded, amount: 200 }] };
	const day = '2026-12-26';
	const props = { account: '1', day, today: day, meal: 'dinner' as const, often, meals: [] };

	const list = render(AddFood, { props }).body;
	const panel = render(AddFood, { props: { ...props, picked: branded } }).body;

	expect(list).toContain('>Heinz Baked beans<');
	expect(list).toContain('aria-label="Add Heinz Baked beans"');
	expect(panel).toMatch(/<h2[^>]*>Heinz Baked beans</);
});

test.each([1.1, 0.58])('a portion of %f times 100 g shows as chosen', (multiplier) => {
	const { body } = render(AmountPanel, {
		props: {
			food: { ...food, portions: [{ name: '1 medium', multiplier }] },
			meal: 'dinner',
			onadd: async () => {}
		}
	});

	expect(body).toMatch(/aria-pressed="true"[^>]*>1 medium, [\d.]+ g</);
});

test("a food's own 100 g portion isn't listed twice", () => {
	const { body } = render(AmountPanel, {
		props: {
			food: { ...food, portions: [{ name: '100 g', multiplier: 1 }] },
			meal: 'dinner',
			onadd: async () => {}
		}
	});

	expect(body.match(/>100 g</g)).toHaveLength(1);
});

test('the amount panel shows the values for the amount, and unknown ones as unknown', () => {
	const { body } = render(AmountPanel, {
		props: { food, meal: 'dinner', onadd: async () => {} }
	});
	const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

	expect(text).toContain('74 kcal per 100 g, from Open Food Facts');
	expect(body).toContain('value="200"');
	expect(text).toMatch(/kcal 148 Protein 9 g Carbs 26 g Fat Unknown/);
	expect(text).toContain('Add to dinner');
});

test('with ounces on, the amount panel is in ounces, and its values are for the exact amount', () => {
	const { body } = render(AmountPanel, {
		props: { food, foodUnit: 'oz', last: 100, meal: 'dinner', onadd: async () => {} }
	});
	const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

	expect(body).toContain('value="3.53"');
	expect(text).toContain('Last time you had 3.5 oz');
	expect(text).toContain('Half can, 7.1 oz');
	expect(text).toContain('74 kcal per 100 g');
	// 100 g, not the 3.53 oz that shows.
	expect(text).toMatch(/kcal 74 /);
	expect(body).toMatch(/aria-pressed="true"[^>]*>3\.5 oz</);
});

test('less and more step in tens, and never reach zero', () => {
	expect([less(200), less(185), less(10), more(200), more(185)]).toEqual([190, 180, 10, 210, 190]);
});
