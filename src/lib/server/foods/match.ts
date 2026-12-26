// Matching and ranking by name. It works on names alone, whichever source they come from.

/** Lower case, without accents or apostrophes, split at anything but letters and digits. */
function words(text: string): string[] {
	return (
		text
			.normalize('NFD')
			.replace(/[\p{M}'’]/gu, '')
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu) ?? []
	);
}

/** The word, and what it could be the plural of: bananas, tomatoes, berries. */
function forms(word: string): string[] {
	const all = [word];
	if (word.length > 3 && word.endsWith('s')) all.push(word.slice(0, -1));
	if (word.length > 4 && word.endsWith('es')) all.push(word.slice(0, -2));
	if (word.length > 4 && word.endsWith('ies')) all.push(`${word.slice(0, -3)}y`);
	return all;
}

/** How well one typed word matches one word of a name. */
function wordMatch(typed: string, word: string): 'whole' | 'part' | null {
	const wordForms = forms(word);
	if (forms(typed).some((form) => wordForms.includes(form))) return 'whole';
	return word.startsWith(typed) ? 'part' : null;
}

/** Lower is better in each, and they're compared in this order. */
type Rank = [
	/** Typed words that only match the start of a word. */
	partWords: number,
	/**
	 * Words before the first comma that weren't typed. CoFID names a food first and describes it
	 * after, so "Bananas, flesh only" is more of a banana than "Banana bread, homemade".
	 */
	otherHeadWords: number,
	/** 0 for a food with portions, which marks the ones people log most. */
	noPortions: number,
	/**
	 * 0 for the food in its most ordinary sense: the name is only what was typed, or CoFID calls it
	 * its "average". So everyday milk comes before evaporated and goats' milk.
	 */
	notTypical: number,
	/** Words anywhere that weren't typed, apart from "average". */
	otherWords: number
];

/** Ranks a name against a query, or gives null unless every typed word is in the name. */
export function matcher(query: string) {
	const typed = words(query);

	return (name: string, hasPortions: boolean): Rank | null => {
		if (typed.length === 0) return null;
		const nameWords = words(name);
		const headLength = words(name.split(',')[0]).length;
		const used = new Set<number>();
		let partWords = 0;

		for (const word of typed) {
			const matches = nameWords.map((nameWord) => wordMatch(word, nameWord));
			const whole = matches.indexOf('whole');
			const at = whole === -1 ? matches.indexOf('part') : whole;
			if (at === -1) return null;
			if (whole === -1) partWords++;
			used.add(at);
		}

		const unused = nameWords.map((_, i) => i).filter((i) => !used.has(i));
		return [
			partWords,
			unused.filter((i) => i < headLength).length,
			hasPortions ? 0 : 1,
			unused.length === 0 || nameWords.includes('average') ? 0 : 1,
			unused.filter((i) => nameWords[i] !== 'average').length
		];
	};
}

export function compareRanks(a: Rank, b: Rank): number {
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return a[i] - b[i];
	}
	return 0;
}
