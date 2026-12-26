<!-- Text to copy as it is, such as a key or a command, with a button that copies it. -->
<script lang="ts">
	import Button from './Button.svelte';

	interface Props {
		label: string;
		text: string;
		/** What the button says. */
		copy: string;
	}

	let { label, text, copy }: Props = $props();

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
	<div class="label" id="{uid}-label">{label}</div>
	<pre aria-labelledby="{uid}-label"><code bind:this={code}>{text}</code></pre>
	<div class="end">
		<Button variant="outlined" onclick={copyText}>{copy}</Button>
		<!-- Always here, because screen readers only announce changes to a region they know about. -->
		<span role="status">{status}</span>
	</div>
</div>

<style>
	.copy {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}

	.label {
		font-size: var(--text-base);
		font-weight: 600;
	}

	/* Wrapped, so that all of it can be seen on a phone. Copying doesn't add the line breaks. */
	pre {
		margin: 0;
		padding: var(--space-4);
		border-radius: var(--radius-medium);
		background: var(--color-soft);
		font-size: var(--text-small);
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.end {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		font-size: var(--text-small);
		font-weight: 600;
	}
</style>
