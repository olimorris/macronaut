<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import { sendForm, UNREACHABLE } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	let { data, form } = $props();

	const refusals = {
		used: 'This invite link has already been used. Each link works once.',
		expired: 'This invite link has expired.',
		cancelled: 'This invite link was cancelled.',
		unknown: "This invite link isn't valid. Check that you have the whole link."
	};

	// The link can stop working between opening the page and sending the form.
	let outcome = $derived(form?.state ?? data.state);

	// With `no-referrer`, a browser sends a plain form post with the origin "null", which SvelteKit
	// refuses. Only a post sent by script gets through, so the button waits for the script.
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head>
	<title>Join Macronaut</title>
</svelte:head>

<PageHeader title="Join Macronaut" />

<!-- Always here, so that screen readers announce a link that stops working. -->
<div role="alert">
	{#if outcome !== 'open'}
		<p>{refusals[outcome]}</p>
		{#if outcome !== 'unknown'}
			<p>Ask the person who sent it for a new one.</p>
		{/if}
	{/if}
</div>

{#if outcome !== 'open'}
	<Button variant="outlined" size="large" href="/(auth)/sign-in">Go to sign in</Button>
{:else if data.signedInAs}
	<p>
		You're already signed in as {data.signedInAs}. This link is for someone who doesn't have an
		account yet, and opening it hasn't used it up.
	</p>
	<Button variant="outlined" size="large" href="/">Go to Macronaut</Button>
{:else}
	<p>Create your account. You're signed in as soon as you have.</p>
	<noscript><p>Turn on JavaScript to create your account.</p></noscript>

	<form method="POST" {@attach sendForm({ problem: UNREACHABLE })}>
		<TextField
			variant="form"
			label="Username"
			name="username"
			value={form?.username ?? ''}
			autocomplete="username"
			autocapitalize="none"
			spellcheck="false"
			error={form?.problems?.username}
			required
		/>
		<TextField
			variant="form"
			label="Email (optional)"
			hint="Another way to sign in. Macronaut never sends email."
			name="email"
			type="email"
			value={form?.email ?? ''}
			autocomplete="email"
			error={form?.problems?.email}
		/>
		<TextField
			variant="form"
			label="Password"
			hint="At least 15 characters. A few random words work well."
			name="password"
			type="password"
			autocomplete="new-password"
			minlength={15}
			error={form?.problems?.password}
			required
		/>
		<Button type="submit" size="large" disabled={!ready}>Create account</Button>
	</form>
{/if}

<style>
	p {
		margin: 0;
		color: var(--color-quiet);
		line-height: 1.45;
		overflow-wrap: anywhere;
	}

	[role='alert'] p {
		color: var(--color-text);
	}

	[role='alert']:not(:has(p)) {
		display: none;
	}
</style>
