<script lang="ts">
	import { onMount } from 'svelte';
	import { readAppearance, setAppearance, type Appearance } from '#lib/ui/appearance.ts';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Switch from '#lib/ui/Switch.svelte';

	// The server can't know the choice, so nothing is selected until the page is in the browser.
	let appearance = $state<Appearance>();

	onMount(() => {
		appearance = readAppearance();
	});
</script>

<svelte:head>
	<title>Settings - Macronaut</title>
</svelte:head>

<PageHeader title="Settings">
	{#snippet actions()}
		<Button variant="round" href="/" label="Close settings" class="phone-only">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

<section>
	<h2>Appearance</h2>
	<Switch
		label="Appearance"
		options={[
			{ value: 'light', label: 'Light' },
			{ value: 'dark', label: 'Dark' },
			{ value: 'device', label: 'Match device' }
		]}
		bind:value={appearance}
		onchange={setAppearance}
	/>
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 28rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}
</style>
