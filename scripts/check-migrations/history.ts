import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Main } from './main.ts';
import { JOURNAL, MIGRATIONS, newEntries, readJournal, REDO, sqlFile } from './migrations.ts';

/** Installs have already run main's migrations, so the branch has to have them exactly as they are. */
export function checkHistory(root: string, main: Main): string[] {
	const failures: string[] = [];

	for (const [file, contents] of main.files) {
		if (file === JOURNAL) continue;
		const path = join(root, file);
		const restore = `Put it back with \`git checkout ${main.commit.slice(0, 12)} -- ${file}\`, and make your change in a new migration. ${REDO}`;
		if (!existsSync(path)) {
			failures.push(`${file} is on main, and this branch renames or removes it. ${restore}`);
		} else if (!readFileSync(path).equals(contents)) {
			failures.push(`${file} is on main, and this branch edits it. ${restore}`);
		}
	}

	const branch = readJournal(root);
	for (const entry of main.entries) {
		const now = branch.find(({ tag }) => tag === entry.tag);
		const restore = `Make its entry the same as on main. ${REDO}`;
		if (!now) {
			failures.push(`${JOURNAL} no longer has main's entry for ${entry.tag}. ${restore}`);
		} else if (!isDeepStrictEqual(now, entry)) {
			failures.push(`${JOURNAL} changes main's entry for ${entry.tag}. ${restore}`);
		}
	}

	// Both lists have the same migrations, so they differ only if the order does.
	const added = newEntries(branch, main.entries);
	const inBranchOrder = branch.filter((entry) => !added.includes(entry));
	const inMainOrder = main.entries.filter(({ tag }) => branch.some((entry) => entry.tag === tag));
	const moved = inBranchOrder.find(({ tag }, index) => tag !== inMainOrder[index].tag);
	if (moved) {
		failures.push(
			`${JOURNAL} has main's entry for ${moved.tag} in a different place. Put main's entries back in main's order. ${REDO}`
		);
	}

	return failures;
}

/** Drizzle skips a new migration, without an error, unless it's newer than all the ones before it. */
export function checkOrder(root: string, main: Main): string[] {
	const failures: string[] = [];
	const branch = readJournal(root);
	// One that's already on main in the same form isn't the branch's to redo.
	const added = newEntries(branch, main.entries).filter(
		(entry) => !main.latestEntries.some((other) => isDeepStrictEqual(other, entry))
	);

	for (const entry of added) {
		const file = sqlFile(entry.tag);
		const index = branch.indexOf(entry);
		const earlier = [...main.latestEntries, ...branch.slice(0, index)];
		const notEarlier = earlier.find(({ when }) => !(entry.when > when));
		const newest = earlier.reduce((a, b) => (b.when > a.when ? b : a), earlier[0]);

		if (notEarlier) {
			failures.push(
				`${file} has the time ${entry.when} in ${JOURNAL}, which isn't later than ${newest.tag}'s ${newest.when}, so an install would skip it. Generate it again. ${REDO}`
			);
		}
		const after = branch
			.slice(index + 1)
			.find(({ tag }) => main.entries.some((other) => other.tag === tag));
		if (after) {
			failures.push(
				`${file} is before main's ${after.tag} in ${JOURNAL}. New migrations go last. Generate it again. ${REDO}`
			);
		}
		if (!existsSync(join(root, file))) {
			failures.push(
				`${file} is missing, but ${JOURNAL} has an entry for it. Add the file, or generate the migration again. ${REDO}`
			);
		}
	}

	const gained = main.latestEntries.filter(
		({ tag }) => ![...branch, ...main.entries].some((entry) => entry.tag === tag)
	);
	if (added.length > 0 && gained.length > 0) {
		failures.push(
			`Main has gained ${gained.map(({ tag }) => sqlFile(tag)).join(', ')} since this branch added ${added.map(({ tag }) => sqlFile(tag)).join(', ')}. Merge main, then generate the branch's migration again. ${REDO}`
		);
	}

	for (const name of readdirSync(join(root, MIGRATIONS))) {
		const file = `${MIGRATIONS}/${name}`;
		if (!name.endsWith('.sql') || main.files.has(file)) continue;
		if (!branch.some(({ tag }) => sqlFile(tag) === file)) {
			failures.push(
				`${file} has no entry in ${JOURNAL}, so it would never run. Delete it, and make the migration with \`bun run db:generate\`, or with \`bun run db:generate --custom\` to write the SQL yourself. ${REDO}`
			);
		}
	}

	return failures;
}
