<!-- Text to copy as it is, such as a key or a command, with a button that copies it. -->
<script lang="ts">
	import Button from './Button.svelte';

	interface Props {
		label: string;
		/** Screen readers always get the label. It's shown when nothing above says what the text is. */
		showLabel?: boolean;
		text: string;
		/** What the button says. */
		copy: string;
		/** Makes it the screen's coral button. */
		main?: boolean;
	}

	let { label, showLabel = false, text, copy, main = false }: Props = $props();

	const uid = $props.id();

	/** How the last copy went, and what was copied. It says nothing about any other text. */
	let last = $state<{ text: string; result: string }>();
	let status = $derived(last?.text === text ? last.result : '');
	let code: HTMLElement;

	async function copyText() {
		const copied = text;
		try {
			await navigator.clipboard.writeText(copied);
			last = { text: copied, result: 'Copied.' };
		} catch {
			// Browsers can refuse, and only offer this over HTTPS.
			getSelection()?.selectAllChildren(code);
			last = {
				text: copied,
				result: "Your browser didn't allow copying. The text is selected, so copy it yourself."
			};
		}
	}
</script>

<div class="copy">
	<div class={['label', { 'visually-hidden': !showLabel }]} id="{uid}-label">{label}</div>
	<pre aria-labelledby="{uid}-label"><code bind:this={code}>{text}</code></pre>
	<Button variant={main ? 'filled' : 'soft'} size="large" onclick={copyText}>
		<svg
			width="20"
			height="20"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<rect x="9" y="9" width="11" height="11" rx="2.5" />
			<path d="M15 5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15" />
		</svg>
		{copy}
	</Button>
	<!-- Always here, because screen readers only announce changes to a region they know about. -->
	<span role="status">{status}</span>
</div>

<style>
	.copy {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}

	.label {
		margin-bottom: calc(var(--space-1-5) - var(--space-3));
		font-size: var(--text-label);
		font-weight: 600;
	}

	/* Wrapped, so that all of it can be seen on a phone. Copying doesn't add the line breaks. */
	pre {
		min-height: var(--height-button);
		margin: 0;
		padding: var(--space-3) var(--space-3-5);
		border: 1.5px solid var(--color-field);
		border-radius: var(--radius-input);
		background: var(--color-card);
		font:
			0.8125rem/1.5 ui-monospace,
			Menlo,
			monospace;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	code {
		font: inherit;
	}

	span {
		font-size: var(--text-label);
		font-weight: 600;
		text-align: center;
	}

	span:empty {
		position: absolute;
	}
</style>
