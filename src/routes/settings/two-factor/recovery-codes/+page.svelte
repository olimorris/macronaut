<script lang="ts">
	import Screen from '../../connections/Screen.svelte';
	import ProofForm from '../ProofForm.svelte';
	import RecoveryCodes from '../RecoveryCodes.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>New recovery codes - Macronaut</title>
</svelte:head>

<Screen
	title="New recovery codes"
	back={{ href: '/settings/two-factor', label: 'Back to two-factor sign-in' }}
>
	{#if form?.recoveryCodes}
		<p>Your old recovery codes no longer work.</p>
		<RecoveryCodes codes={form.recoveryCodes} />
	{:else}
		<p>This makes a new set. None of your old recovery codes will work after it.</p>
		<ProofForm submit="Make new codes" problems={form?.problems} />
	{/if}
</Screen>
