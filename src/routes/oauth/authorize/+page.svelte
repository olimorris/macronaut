<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import PermissionChoice from '#lib/ui/PermissionChoice.svelte';
	import Screen from '../../settings/connections/Screen.svelte';

	let { data } = $props();

	// A second press would make a second connection.
	let sent = $state(false);
	const onsubmit = () => {
		sent = true;
	};
</script>

<svelte:head>
	<title>Let {data.appName} use Macronaut? - Macronaut</title>
</svelte:head>

<Screen>
	<header>
		<Logo />
		<h1>Let {data.appName} use Macronaut?</h1>
		<p>
			{data.appName} is asking to use your account. What it reads, your weight included, is sent to the
			company that runs its AI. That company sees anything it adds too.
		</p>
	</header>

	<PermissionChoice legend="What it can do" permissions={data.permissions} form="allow" />

	<Card as="ul" rows>
		<li><ListRow title={data.username} detail="The account you're signed in to" /></li>
		<li><ListRow title={data.returnsTo} detail="Where you go next, whichever you choose" /></li>
	</Card>

	<p class="quiet">
		Only allow this if you started it yourself, in {data.appName}. You can end it at any time in
		Settings.
	</p>

	{#snippet foot()}
		<!-- Not sent by script, because the answer leads to another site. -->
		<form method="POST" action="?/refuse&{data.query}" {onsubmit}>
			<Button type="submit" variant="outlined" size="large" disabled={sent}>Refuse</Button>
		</form>
		<form id="allow" method="POST" action="?/allow&{data.query}" {onsubmit}>
			<Button type="submit" size="large" disabled={sent}>Allow</Button>
		</form>
	{/snippet}
</Screen>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	/* Only the mark, and larger. The title says the name. */
	header :global(.logo svg) {
		width: 4rem;
		height: 4rem;
	}

	header :global(.logo span) {
		display: none;
	}

	h1 {
		font-size: var(--text-title);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	form {
		display: grid;
	}
</style>
