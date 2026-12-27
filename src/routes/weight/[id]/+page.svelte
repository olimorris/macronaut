<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import CorrectWeight from '../CorrectWeight.svelte';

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
	<div class="fields">
		<CorrectWeight weight={data.weight} unit={data.unit} problems={form?.problems} />
	</div>
{/key}

<Notice />

<style>
	.fields {
		max-width: 28rem;
	}
</style>
