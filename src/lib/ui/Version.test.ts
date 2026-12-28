import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import Version from './Version.svelte';

const REPOSITORY = 'https://github.com/olimorris/macronaut';
const HASH = 'a7e03b1c9d2f4e6a8b0c1d3e5f7a9b1c3d5e7f90';
const SUBJECT = 'feat: search Open Food Facts by pressing Enter (#84)';

type Props = {
	version?: string;
	commit?: { hash: string; subject: string } | null;
	oneLine?: boolean;
};

/** Each link's words and address. */
const linksOf = (props: Props) =>
	[...render(Version, { props }).body.matchAll(/<a\s[^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map(
		([, href, words]) => [words.replace(/<!--.*?-->/g, '').trim(), href]
	);

const release = ['v1.2.3', `${REPOSITORY}/releases/tag/v1.2.3`];
const withSubject = (subject: string) => ({
	version: '1.2.3',
	commit: { hash: HASH, subject }
});

test('the version links to its release, and the subject to its commit', () => {
	expect(linksOf(withSubject(SUBJECT))).toEqual([
		release,
		[SUBJECT, `${REPOSITORY}/commit/${HASH}`]
	]);
});

test.each(['chore(main): release 1.2.3', 'chore(main): release 1.2.3 (#90)'])(
	'the release commit, "%s", shows only the version',
	(subject) => {
		expect(linksOf(withSubject(subject))).toEqual([release]);
	}
);

test.each([
	'chore(main): release 1.2.30',
	'chore(main): release 1.2.2 (#90)',
	'revert: chore(main): release 1.2.3'
])('"%s" is not this release, so it shows', (subject) => {
	expect(linksOf(withSubject(subject))).toHaveLength(2);
});

test('without a commit, only the version shows', () => {
	expect(linksOf({ version: '1.2.3', commit: null })).toEqual([release]);
});

describe('a subject kept to one line', () => {
	test('has all of it in a tooltip', () => {
		const { body } = render(Version, { props: { ...withSubject(SUBJECT), oneLine: true } });

		expect(body).toContain(`title="${SUBJECT}"`);
	});
});
