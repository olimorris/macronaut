// `bun run check:migrations`. Fails if this branch would break, skip or lose data on an install that
// has main's migrations (ADR 0002). Node runs this, because `better-sqlite3` doesn't work on Bun.
import { checkHistory, checkOrder } from './history.ts';
import { readMain, type Main } from './main.ts';
import { checkSchema } from './schema.ts';
import { checkUpgrade } from './upgrade.ts';

const checks: [name: string, passed: string, run: (root: string, main: Main) => string[]][] = [
	['History', "main's migrations are untouched", checkHistory],
	['Order', 'new migrations are the newest', checkOrder],
	['Schema', 'migrations cover all of schema.ts', checkSchema],
	['Upgrade', 'an install with data upgrades with its rows intact', checkUpgrade]
];

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

try {
	const root = process.cwd();
	const main = readMain(root);
	console.log(`Comparing with main at ${main.commit.slice(0, 12)}`);

	const results = checks.map(([name, passed, run]) => {
		let failures: string[];
		try {
			failures = run(root, main);
		} catch (error) {
			failures = [message(error)];
		}
		return { name, passed, failures };
	});

	for (const { name, passed, failures } of results) {
		if (failures.length === 0) console.log(`✓ ${name}: ${passed}`);
		for (const failure of failures) console.error(`✗ ${name}: ${failure}\n`);
	}
	if (results.some(({ failures }) => failures.length > 0)) process.exitCode = 1;
} catch (error) {
	console.error(message(error));
	process.exitCode = 1;
}
