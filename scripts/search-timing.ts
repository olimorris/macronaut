// Times `searchFoods` on a database with CoFID only, then with the USDA's foods too (ADR 0061).
// Usage: node scripts/search-timing.ts [--recipes]
// With `--recipes`, there are also ten recipes of each dataset's foods, which search works out.

import { mkdtempSync, rmSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { runnerImport } from 'vite';

const QUERIES = ['chicken', 'chick', 'chicken breast', 'cheese', 'c', 'xylophone'];
const RUNS = 50;
/** Entries in the person's log, which `loggedFirst` reads. */
const LOGGED = 1000;

const load = async <T>(path: string) =>
	(await runnerImport<T>(path, { configFile: false, logLevel: 'error' })).module;
const at = '/src/lib/server';
const { openDatabase } = await load<typeof import('../src/lib/server/db/index.ts')>(
	`${at}/db/index.ts`
);
const { addUser } = await load<typeof import('../src/lib/server/db/testing.ts')>(
	`${at}/db/testing.ts`
);
const { loadCofidFoods } = await load<typeof import('../src/lib/server/foods/cofid.ts')>(
	`${at}/foods/cofid.ts`
);
const { loadUsdaFoods } = await load<typeof import('../src/lib/server/foods/usda.ts')>(
	`${at}/foods/usda.ts`
);
const { searchFoods } = await load<typeof import('../src/lib/server/foods/search.ts')>(
	`${at}/foods/search.ts`
);
const { addLogEntry } = await load<typeof import('../src/lib/server/log/entries.ts')>(
	`${at}/log/entries.ts`
);

const { saveRecipe } = await load<typeof import('../src/lib/server/recipes/index.ts')>(
	`${at}/recipes/index.ts`
);

const folder = mkdtempSync(join(tmpdir(), 'macronaut-timing-'));
const db = openDatabase(join(folder, 'app.db'));
const userId = addUser(db);
loadCofidFoods(db);
const withRecipes = process.argv.includes('--recipes');

/** Ten recipes of five foods each. */
function addRecipes(source: 'cofid' | 'usda') {
	if (!withRecipes) return;
	for (let i = 0; i < 10; i++) {
		const ingredients = [1, 2, 3, 4, 5].map((n) => ({ source, foodId: i * 5 + n, amount: 100 }));
		saveRecipe(db, userId, { name: `Dish ${i}`, portions: 4, cookedWeight: null, ingredients });
	}
}
addRecipes('cofid');
db.transaction(() => {
	for (let i = 0; i < LOGGED; i++) {
		addLogEntry(db, {
			userId,
			day: '2026-12-30',
			meal: 'lunch',
			addedBy: 'person',
			isEstimate: false,
			calories: 100,
			cofidFoodId: (i % 200) + 1
		});
	}
});

const milliseconds = (work: () => unknown) => {
	const start = performance.now();
	work();
	return performance.now() - start;
};
const median = (times: number[]) => times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
const row = (name: string, times: number[]) =>
	console.log(`| ${name} | ${median(times).toFixed(1)} ms | ${Math.max(...times).toFixed(1)} ms |`);

function measure(title: string) {
	const search = (query: string) => searchFoods(db, userId, query, { loggedFirst: true });
	// Once each first, so that compiling the code isn't measured.
	QUERIES.forEach(search);
	console.log(`\n${title}\n\n| Query | Median | Slowest |\n| --- | --- | --- |`);
	const all = QUERIES.flatMap((query) => {
		const times = Array.from({ length: RUNS }, () => milliseconds(() => search(query)));
		row(`\`${query}\``, times);
		return times;
	});
	row('All', all);
}

console.log(
	`${cpus()[0].model}, ${cpus().length} CPUs, ${Math.round(totalmem() / 2 ** 30)} GB, ` +
		`Node ${process.version}, ${process.platform}. ${RUNS} runs of each query.`
);
measure('CoFID only');
console.log(
	`\nFirst load of the USDA's foods: ${milliseconds(() => loadUsdaFoods(db)).toFixed(0)} ms`
);
console.log(`Load at a later start: ${milliseconds(() => loadUsdaFoods(db)).toFixed(0)} ms`);
addRecipes('usda');
measure('CoFID and USDA');

db.$client.close();
rmSync(folder, { recursive: true });
