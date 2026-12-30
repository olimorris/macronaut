// Usage: bun run data:usda <path to the FNDDS zip> <path to the Foundation Foods zip>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readDownloads, toFoods, toJson, unzip } from './usda.ts';

const paths = process.argv.slice(2);
if (paths.length !== 2) {
	console.error('Usage: bun run data:usda <path to the FNDDS zip> <path to the Foundation zip>');
	process.exit(1);
}

const foods = toFoods(readDownloads(paths.map((path) => unzip(readFileSync(path)))));
mkdirSync(new URL('../data/usda/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/usda/foods.json', import.meta.url), toJson(foods));
console.log(`Wrote ${foods.length} foods to data/usda/foods.json`);
