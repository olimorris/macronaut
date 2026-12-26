<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import WeightFields from '../WeightFields.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Correct a weight - Macronaut</title>
</svelte:head>

<PageHeader title="Correct a weight">
	{#snippet actions()}
		<Button variant="round" href="/weight" label="Close"><CloseIcon /></Button>
	{/snippet}
</PageHeader>

<!-- Keyed, so the fields start again if this page moves to another weight. -->
{#key data.weight.id}
	<form method="POST" action="?/save" {@attach sendForm()}>
		<WeightFields
			unit={data.unit}
			kg={data.weight.kg}
			day={data.weight.day}
			time={data.weight.time}
			problems={form?.problems}
		/>
		<Button type="submit" size="large">Save</Button>
	</form>

	<form method="POST" action="?/remove" {@attach sendForm()}>
		<Button type="submit" variant="outlined" size="large">Delete weight</Button>
	</form>
{/key}

<Notice />

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: 28rem;
	}
</style>
