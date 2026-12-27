<script lang="ts">
	import Card from '#lib/ui/Card.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import Notice from '#lib/ui/Notice.svelte';

	let { children } = $props();
</script>

<div class="page">
	<Logo />
	<Card class="content">{@render children()}</Card>
</div>

<Notice />

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		width: 100%;
		max-width: 26rem;
		margin: 0 auto;
	}

	.page :global(.content) {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-4) var(--space-5);
	}

	.page :global(form) {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .page {
			margin: auto;
		}

		:global(:where(:root:not([data-layout='split']))) .page :global(.content) {
			padding: var(--space-5) var(--space-5) var(--space-7);
		}
	}
</style>
