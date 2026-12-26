<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { settingsLink } from '#lib/ui/navigation.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import SettingsIcon from '#lib/ui/SettingsIcon.svelte';
</script>

<svelte:head>
	<title>Macronaut</title>
</svelte:head>

<PageHeader title="Macronaut">
	{#snippet actions()}
		<Button variant="round" href={settingsLink.href} label={settingsLink.label} class="phone-only">
			<SettingsIcon />
		</Button>
	{/snippet}
</PageHeader>
