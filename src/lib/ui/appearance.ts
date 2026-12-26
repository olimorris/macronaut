/** The Appearance choice, stored on this device. app.html applies it before the first paint. */
export type Appearance = 'light' | 'dark' | 'device';

const KEY = 'appearance';

export function readAppearance(): Appearance {
	try {
		const saved = localStorage.getItem(KEY);
		return saved === 'light' || saved === 'dark' ? saved : 'device';
	} catch {
		return 'device';
	}
}

export function setAppearance(appearance: Appearance): void {
	// With no data-theme, the CSS follows the device, including when it changes.
	if (appearance === 'device') delete document.documentElement.dataset.theme;
	else document.documentElement.dataset.theme = appearance;

	// The colour of the browser's bars. There's one for each theme, and `media` picks between them.
	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		const { theme } = meta.dataset;
		if (appearance === 'device') meta.media = `(prefers-color-scheme: ${theme})`;
		else meta.media = theme === appearance ? 'all' : 'not all';
	}

	try {
		localStorage.setItem(KEY, appearance);
	} catch {
		// Storage is blocked, so the choice lasts until the page is closed.
	}
}
