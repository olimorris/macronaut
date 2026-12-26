<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm, UNREACHABLE } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>Set up Macronaut</title>
</svelte:head>

<PageHeader title="Set up Macronaut" />

<p>Create the first account. It's the admin, and nobody else can sign up after it.</p>

<form method="POST" {@attach sendForm({ problem: UNREACHABLE })}>
	<TextField
		variant="form"
		label="Setup code"
		hint="It's in the server's log."
		name="code"
		value={form?.code ?? ''}
		autocomplete="off"
		autocapitalize="characters"
		spellcheck="false"
		error={form?.problems.code}
		required
	/>
	<TextField
		variant="form"
		label="Username"
		name="username"
		value={form?.username ?? ''}
		autocomplete="username"
		autocapitalize="none"
		spellcheck="false"
		error={form?.problems.username}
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
		error={form?.problems.email}
	/>
	<TextField
		variant="form"
		label="Password"
		hint="At least 15 characters. A few random words work well."
		name="password"
		type="password"
		autocomplete="new-password"
		minlength={15}
		error={form?.problems.password}
		required
	/>
	<Button type="submit" size="large">Create account</Button>
</form>

<style>
	p {
		margin: 0;
		color: var(--color-quiet);
		line-height: 1.45;
	}
</style>
