<script lang="ts">
	import Button from '#lib/ui/Button.svelte';

	let { codes }: { codes: string[] } = $props();
</script>

<!-- Focused when it appears, so a screen reader reads it and the keyboard carries on from here. -->
<h2 tabindex="-1" {@attach (heading) => heading.focus()}>Save your recovery codes</h2>
<p>
	Each code signs you in once if you lose your phone. Keep them somewhere other than your phone.
	<strong>They won't be shown again.</strong>
</p>
<ul>
	{#each codes as code (code)}
		<li><code>{code}</code></li>
	{/each}
</ul>
<Button size="large" href="/settings">I've saved them</Button>

<style>
	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	/* One tap selects them all, for copying. */
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-4);
		border-radius: var(--radius-large);
		background: var(--color-soft);
		list-style: none;
		user-select: all;
	}

	code {
		font-size: var(--text-medium);
		white-space: nowrap;
	}
</style>
