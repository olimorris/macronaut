/** Copies text that `CopyText.svelte` can't show, as the key and codes have their own layouts. */
export class Copying {
	/** How the last copy went. */
	status = $state('');

	/** If the browser refuses, it selects the text in `shown` instead. */
	async copy(text: string, shown: HTMLElement) {
		try {
			await navigator.clipboard.writeText(text);
			this.status = 'Copied.';
		} catch {
			// Browsers can refuse, and only offer this over HTTPS.
			getSelection()?.selectAllChildren(shown);
			this.status = "Your browser didn't allow copying. The text is selected, so copy it yourself.";
		}
	}
}
