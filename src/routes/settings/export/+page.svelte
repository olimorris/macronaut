<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Screen from '../connections/Screen.svelte';
</script>

<svelte:head>
	<title>Export your data - Macronaut</title>
</svelte:head>

<!-- Plain forms, so the browser asks for each file itself and saves it. -->
<Screen title="Export your data" back={{ href: '/settings', label: 'Back to settings' }}>
	<p class="quiet">CSV files, which open in a spreadsheet.</p>
	<Card as="section">
		<h2>Food log</h2>
		<p>Everything you've logged, with a row for each food.</p>
		<form action={resolve('/settings/export/food-log.csv')} data-sveltekit-reload>
			<Button type="submit" size="large">Download food log</Button>
		</form>
	</Card>
	<Card as="section">
		<h2>Weights</h2>
		<p>Every weight you've saved, in kg.</p>
		<form action={resolve('/settings/export/weights.csv')} data-sveltekit-reload>
			<Button type="submit" size="large" variant="soft">Download weights</Button>
		</form>
	</Card>
</Screen>

<style>
	form {
		display: grid;
	}
</style>
