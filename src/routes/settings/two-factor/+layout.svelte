<script lang="ts">
	import Notice from '#lib/ui/Notice.svelte';

	let { children } = $props();
</script>

<div class="page">
	{@render children()}
</div>

<Notice />

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		width: 100%;
		max-width: 28rem;
	}

	.page :global(form) {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.page :global(p) {
		margin: 0;
		line-height: 1.45;
	}
</style>
