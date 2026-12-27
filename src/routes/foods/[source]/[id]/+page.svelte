<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import OffCredit from '#lib/ui/OffCredit.svelte';

	let { data } = $props();

	let fix = $derived(data.kind === 'off');
	let title = $derived(fix ? 'Fix this food' : 'Edit food');
	let confirming = $state(false);
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

<!-- Keyed, so the fields start again if this page moves to another food. -->
{#key `${data.kind}-${data.food.id}`}
	<FoodForm
		{title}
		about={fix
			? 'This came from Open Food Facts. Your fix only changes it for you.'
			: 'Everyone on this server sees your changes. Entries already logged stay as they are.'}
		back={data.back ? { href: '/add', query: data.back } : { href: '/foods' }}
		action="?/save{data.keep}"
		kind={data.kind}
		food={data.food}
		submit={fix ? 'Save fix' : 'Save food'}
	>
		{#if fix}
			<OffCredit barcode={data.food.barcode} />
		{/if}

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
					<Button type="submit" variant="delete" size="large">Yes, delete it</Button>
					<Button variant="outlined" size="large" onclick={() => (confirming = false)}>
						Keep it
					</Button>
				</form>
			{:else}
				<Button variant="delete" size="large" onclick={() => (confirming = true)}>
					Delete food
				</Button>
			{/if}
		{/if}
	</FoodForm>
{/key}

<Notice />

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		overflow-wrap: anywhere;
	}
</style>
