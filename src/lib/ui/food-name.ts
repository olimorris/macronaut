/** The name a food is shown, searched and logged by. The browser and the server both use it. */

/** Lower case, without accents or apostrophes, split at anything but letters and digits. */
export function words(text: string): string[] {
	return (
		text
			.normalize('NFD')
			.replace(/[\p{M}'’]/gu, '')
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu) ?? []
	);
}

/** True if the words of `part` are in `whole`, together and in order. */
function includes(whole: string[], part: string[]) {
	return whole.some((_, start) => part.every((word, i) => whole[start + i] === word));
}

/**
 * Such as "Pringles Sour Cream & Onion". The brand is left out if there isn't one, or if the name
 * already has it.
 */
export function foodName({ name, brand }: { name: string; brand?: string | null }): string {
	return !brand || includes(words(name), words(brand)) ? name : `${brand} ${name}`;
}
