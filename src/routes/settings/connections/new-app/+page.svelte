<script lang="ts">
	import { flushSync } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import Made from '../Made.svelte';
	import Screen from '../Screen.svelte';

	let { data, form } = $props();

	const GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md';
	const BACK = { href: '/settings/connections', label: 'Back to connections' } as const;

	const uid = $props.id();

	/** The one shown when the page was left. Browsers can bring a page back as it was. */
	let left = $state<string>();
	let made = $derived(form?.made?.id === left ? undefined : form?.made);
	let failed = $derived(form?.problems && form);

	// A second press would add a second app, and only the last secret is shown.
	let sending = $state(false);
	$effect(() => {
		if (form) sending = false;
	});
</script>

<svelte:head>
	<title>{made ? 'Your new app' : 'Add another app'} - Macronaut</title>
</svelte:head>

<svelte:window onpagehide={() => flushSync(() => (left = form?.made?.id))} />

{#if made}
	<Made title="Your new app" name={made.name} label="Secret" token={made.secret} copy="Copy secret">
		{#snippet warning()}
			Paste it into {made.name}. If you lose it, remove the app and add it again.
		{/snippet}
		<section>
			<CopyText label="ID" showLabel text={made.id} copy="Copy ID" />
			<CopyText label="Macronaut's address" showLabel text={data.mcp ?? ''} copy="Copy address" />
		</section>
		<section>
			<h2>What's next</h2>
			{#if made.needsAddress}
				<p>
					Enter these in {made.name}. When it shows its redirect address,
					<a href={resolve(`/settings/connections/apps/${made.id}` as '/')}>
						add the address here
					</a>. It can't connect until you do.
				</p>
			{:else}
				<p>Enter these in {made.name}, then connect from there.</p>
			{/if}
		</section>
	</Made>
{:else}
	<Screen title="Add another app" back={BACK}>
		<p class="quiet">
			For an app that isn't built in, and that connects to an MCP server with OAuth and lets you
			type in a client ID and secret. What it reads, your weight included, is sent to the company
			that runs it.
		</p>
		<p><a href={GUIDE} target="_blank" rel="noreferrer">How to connect another app</a></p>
		{#if data.mcp}
			<form
				id={uid}
				method="POST"
				action="?/addApp"
				onsubmit={() => (sending = true)}
				{@attach sendForm({ onlost: () => (sending = false) })}
			>
				<TextField
					variant="form"
					label="Name"
					hint="Shown when it asks to connect, and in Connections"
					name="name"
					value={failed?.name}
					maxlength={data.maxNameLength}
					autocomplete="off"
					error={failed?.problems.name}
					required
				/>
				<TextField
					variant="form"
					label="Redirect address"
					hint="Copy it from the app. If it only shows it after you enter an ID, leave this blank for now"
					name="redirectUri"
					value={failed?.redirectUri}
					inputmode="url"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					error={failed?.problems.redirectUri}
				/>
			</form>
		{:else}
			<p>
				Connecting apps is off, because <code>ORIGIN</code> isn't set. Whoever runs Macronaut can turn
				it on.
			</p>
		{/if}
		{#snippet foot()}
			{#if data.mcp}
				<Button type="submit" size="large" form={uid} disabled={sending}>Add app</Button>
			{:else}
				<Button variant="outlined" size="large" href="/settings/connections">Done</Button>
			{/if}
		{/snippet}
	</Screen>

	<Notice />
{/if}

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
	}
</style>
