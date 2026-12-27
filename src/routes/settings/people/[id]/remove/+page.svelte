<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import Screen from '../../../connections/Screen.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Remove {data.username}? - Macronaut</title>
</svelte:head>

<Screen
	title="Remove {data.username}?"
	back={{ href: '/settings/people', label: 'Back to people' }}
>
	<Card as="section">
		<h2>What's deleted</h2>
		<ul>
			<li>Their account. They're signed out on every device, and their connections end</li>
			<li>Everything they've logged, and their weights</li>
			<li>Their targets and saved meals</li>
			<li>Their own fixes to scanned foods, which only they can see</li>
		</ul>
	</Card>

	<Card as="section">
		<h2>What stays</h2>
		<ul>
			<li>
				Foods and recipes they created. Everyone can still find them, but nobody can edit them
			</li>
			<li>Everything other people have logged, including those foods</li>
		</ul>
	</Card>

	<WarningBox title="You can't undo this" />

	<form method="POST" {@attach sendForm()}>
		<Button variant="outlined" size="large" href="/settings/people">Keep {data.username}</Button>
		<Button type="submit" variant="delete" size="large">Remove {data.username}</Button>
	</form>
</Screen>

<Notice />

<style>
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-left: var(--space-5);
	}

	/* Side by side when both names fit. */
	form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	form :global(.button) {
		flex: 1 1 auto;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
</style>
