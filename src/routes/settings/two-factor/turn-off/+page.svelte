<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import ProofForm from '../ProofForm.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>Turn off two-factor sign-in - Macronaut</title>
</svelte:head>

<PageHeader title="Turn off two-factor">
	{#snippet actions()}
		<Button variant="round" href="/settings/two-factor" label="Back">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

<p>Signing in will need only your password. Your key and recovery codes are deleted.</p>

<ProofForm submit="Turn off" problems={form?.problems} />
