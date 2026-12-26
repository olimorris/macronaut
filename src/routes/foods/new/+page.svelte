<script lang="ts">
	import { resolve } from '$app/paths';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
</script>

<svelte:head>
	<title>Create a food - Macronaut</title>
</svelte:head>

<PageHeader title="Create a food">
	{#snippet actions()}
		<a class="close" href={resolve('/foods')} aria-label="Close"><CloseIcon /></a>
	{/snippet}
</PageHeader>

<div class="form">
	<FoodForm action="" submit="Save food" />
</div>

<style>
	.form {
		max-width: 28rem;
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}
</style>
