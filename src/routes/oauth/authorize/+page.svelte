<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PermissionChoice from '#lib/ui/PermissionChoice.svelte';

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

<PermissionChoice legend="What it can do" permissions={data.permissions} form="allow" />

<p>
	What {data.appName} reads, your weight included, is sent to the company that runs its AI. That company
	sees anything it adds too.
</p>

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
	<form id="allow" method="POST" action="?/allow&{data.query}" {onsubmit}>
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
