<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';

	let { data } = $props();

	// A second press would make a second connection.
	let sent = $state(false);
	const onsubmit = () => {
		sent = true;
	};
</script>

<svelte:head>
	<title>Connect {data.appName}? - Macronaut</title>
</svelte:head>

<PageHeader title="Connect {data.appName}?" />

<p>{data.appName} is asking to use your Macronaut account.</p>

<section>
	<h2>What it could do</h2>
	<ul>
		{#each data.allows as allowed (allowed)}
			<li>{allowed}</li>
		{/each}
	</ul>
	<p>It can't add, change or delete anything.</p>
</section>

<div class="facts">
	<ListRow title={data.username} detail="The account you're signed in to" />
	<ListRow title={data.returnsTo} detail="Where you go next, whichever you choose" />
</div>

<p>Only allow this if you started it yourself, in {data.appName}.</p>

<!-- Not sent by script, because the answer leads to another site. -->
<div class="choices">
	<form method="POST" action="?/refuse&{data.query}" {onsubmit}>
		<Button type="submit" variant="outlined" size="large" disabled={sent}>Refuse</Button>
	</form>
	<form method="POST" action="?/allow&{data.query}" {onsubmit}>
		<Button type="submit" size="large" disabled={sent}>Allow</Button>
	</form>
</div>

<style>
	p {
		margin: 0;
		max-width: 32rem;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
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

	.facts {
		max-width: 32rem;
		overflow-wrap: anywhere;
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
