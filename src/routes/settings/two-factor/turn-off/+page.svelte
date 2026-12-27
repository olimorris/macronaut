<script lang="ts">
	import Screen from '../../connections/Screen.svelte';
	import ProofForm from '../ProofForm.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>Turn off two-factor sign-in - Macronaut</title>
</svelte:head>

<Screen
	title="Turn off two-factor"
	back={{ href: '/settings/two-factor', label: 'Back to two-factor sign-in' }}
>
	<p>Signing in will need only your password. Your key and recovery codes are deleted.</p>
	<ProofForm submit="Turn off" variant="delete" problems={form?.problems} />
</Screen>
