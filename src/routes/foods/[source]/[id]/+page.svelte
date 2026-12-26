<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';

	let { data } = $props();

	let fix = $derived(data.kind === 'off');
	let title = $derived(fix ? 'Fix food' : 'Edit food');
	let closeHref = $derived(data.back ? `${resolve('/add')}${data.back}` : resolve('/foods'));
	let confirming = $state(false);
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

<PageHeader {title}>
	{#snippet actions()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="close" href={closeHref} aria-label="Close"><CloseIcon /></a>
	{/snippet}
</PageHeader>

<!-- Keyed, so the fields start again if this page moves to another food. -->
{#key `${data.kind}-${data.food.id}`}
	<div class="body">
		<p>
			{fix
				? 'Your changes are only for you. Entries already logged stay as they are.'
				: 'Everyone on this install sees your changes. Entries already logged stay as they are.'}
		</p>

		<FoodForm action="?/save{data.keep}" kind={data.kind} food={data.food} submit="Save" />

		{#if data.food.fixed}
			<form method="POST" action="?/reset{data.keep}" {@attach sendForm()}>
				<Button type="submit" variant="outlined" size="large">
					Go back to the original values
				</Button>
			</form>
		{/if}

		{#if !fix}
			{#if confirming}
				<form method="POST" action="?/delete{data.keep}" {@attach sendForm()}>
					<p>
						Delete {data.food.name} for everyone? It can't be undone. Entries already logged stay.
					</p>
					<Button type="submit" size="large">Yes, delete it</Button>
					<Button variant="outlined" size="large" onclick={() => (confirming = false)}>
						Keep it
					</Button>
				</form>
			{:else}
				<Button variant="outlined" size="large" onclick={() => (confirming = true)}>
					Delete food
				</Button>
			{/if}
		{/if}
	</div>
{/key}

<Notice />

<style>
	.body,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.body {
		max-width: 28rem;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
		overflow-wrap: anywhere;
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
