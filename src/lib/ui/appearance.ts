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

	try {
		localStorage.setItem(KEY, appearance);
	} catch {
		// Storage is blocked, so the choice lasts until the page is closed.
	}
}
