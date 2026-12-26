<script lang="ts">
	import Logo from '#lib/ui/Logo.svelte';
	import Notice from '#lib/ui/Notice.svelte';

	let { children } = $props();
</script>

<div class="card">
	<Logo />
	{@render children()}
</div>

<Notice />

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		width: 100%;
		max-width: 24rem;
		margin: 0 auto;
	}

	.card :global(form) {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	@media (min-width: 768px) {
		.card {
			margin: auto;
		}
	}
</style>
