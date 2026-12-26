// Usage: bun run data:cofid <path to the CoFID 2021 xlsx>

import { writeFileSync } from 'node:fs';
import { readSheet } from 'read-excel-file/node';
import { toFoods, toJson } from './cofid.ts';

const xlsx = process.argv[2];
if (!xlsx) {
	console.error('Usage: bun run data:cofid <path to the CoFID 2021 xlsx>');
	process.exit(1);
}

const foods = toFoods(
	await readSheet(xlsx, '1.3 Proximates'),
	await readSheet(xlsx, '1.4 Inorganics')
);
const output = new URL('../data/cofid/foods.json', import.meta.url);
writeFileSync(output, toJson(foods));
console.log(`Wrote ${foods.length} foods to data/cofid/foods.json`);
