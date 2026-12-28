import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import Version from './Version.svelte';

const REPOSITORY = 'https://github.com/olimorris/macronaut';
const HASH = 'a7e03b1c9d2f4e6a8b0c1d3e5f7a9b1c3d5e7f90';

/** Each link's name as a screen reader says it, and its address. */
const linksOf = (commit: string | null) =>
	[
		...render(Version, { props: { version: '1.2.3', commit } }).body.matchAll(
			/<a\s([^>]*)>(.*?)<\/a>/gs
		)
	].map(([, attributes, inside]) => [
		attributes.match(/aria-label="([^"]*)"/)?.[1] ?? inside.replace(/<[^>]*>/g, '').trim(),
		attributes.match(/href="([^"]*)"/)?.[1]
	]);

const repository = ['Macronaut on GitHub', REPOSITORY];
const release = ['v1.2.3', `${REPOSITORY}/releases/tag/v1.2.3`];

test('the icon links to the repository, the version to its release and the short hash to its commit', () => {
	expect(linksOf(HASH)).toEqual([repository, release, ['a7e03b1', `${REPOSITORY}/commit/${HASH}`]]);
});

test('without a commit, only the icon and version show', () => {
	expect(linksOf(null)).toEqual([repository, release]);
});

test('every link opens in a new tab, without sending the address of this server', () => {
	const { body } = render(Version, { props: { version: '1.2.3', commit: HASH } });
	const links = body.match(/<a\s[^>]*>/g)!;
	expect(links).toHaveLength(3);
	for (const link of links) {
		expect(link).toContain('target="_blank"');
		expect(link).toContain('rel="noreferrer"');
	}
});
