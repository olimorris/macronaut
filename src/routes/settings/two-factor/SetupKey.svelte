<!-- The key, for an authenticator app that can't scan the QR code. -->
<script lang="ts">
	import Card from '#lib/ui/Card.svelte';
	import { Copying } from './copying.svelte.ts';
	import CopyIcon from './CopyIcon.svelte';

	let { key }: { key: string } = $props();

	const copying = new Copying();
	let code: HTMLElement;
</script>

<Card>
	<div class="row">
		<div class="words">
			<span class="label" id="key">Key</span>
			<code aria-labelledby="key" bind:this={code}>{key.match(/.{1,4}/g)?.join(' ')}</code>
		</div>
		<button type="button" aria-label="Copy the key" onclick={() => copying.copy(key, code)}>
			<CopyIcon />Copy
		</button>
	</div>
	<!-- Always here, because screen readers only announce changes to a region they know about. -->
	<p role="status">{copying.status}</p>
</Card>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.words {
		flex: 1;
		min-width: 0;
	}

	.label {
		display: block;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	/* One tap selects the whole key, for copying it on a phone. */
	code {
		font: inherit;
		font-weight: 600;
		user-select: all;
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: transparent;
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
	}

	p {
		font-size: var(--text-label);
		font-weight: 600;
	}

	p:empty {
		position: absolute;
	}
</style>
