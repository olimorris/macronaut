<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import ProofForm from '../ProofForm.svelte';
	import RecoveryCodes from '../RecoveryCodes.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>New recovery codes - Macronaut</title>
</svelte:head>

<PageHeader title="New recovery codes">
	{#snippet actions()}
		<Button variant="round" href="/settings/two-factor" label="Back">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

{#if form?.recoveryCodes}
	<p>Your old recovery codes no longer work.</p>
	<RecoveryCodes codes={form.recoveryCodes} />
{:else}
	<p>This makes a new set. None of your old recovery codes will work after it.</p>

	<ProofForm submit="Make new codes" problems={form?.problems} />
{/if}
