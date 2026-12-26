<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Remove {data.username}? - Macronaut</title>
</svelte:head>

<PageHeader title="Remove {data.username}?" />

<section>
	<h2>What's deleted</h2>
	<ul>
		<li>Their account. They're signed out on every device</li>
		<li>Everything they've logged</li>
		<li>Their goals</li>
		<li>Their own fixes to scanned foods, which only they can see</li>
	</ul>
</section>

<section>
	<h2>What stays</h2>
	<ul>
		<li>Foods they created. Everyone can still find them, but nobody can edit them</li>
		<li>Everything other people have logged, including those foods</li>
	</ul>
</section>

<p>You can't undo this.</p>

<form method="POST" {@attach sendForm()}>
	<Button variant="outlined" href="/settings/people">Keep {data.username}</Button>
	<Button type="submit">Remove {data.username}</Button>
</form>

<Notice />

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 32rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	ul {
		margin: 0;
		padding-left: var(--space-5);
		line-height: 1.6;
	}

	p {
		margin: 0;
		font-weight: 600;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	form :global(.button) {
		max-width: 100%;
		overflow-wrap: anywhere;
	}
</style>
