<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>Sign in - Macronaut</title>
</svelte:head>

<PageHeader title="Sign in" />

<form method="POST" {@attach sendForm()}>
	<TextField
		variant="form"
		label="Email or username"
		name="login"
		value={form?.login ?? ''}
		autocomplete="username"
		autocapitalize="none"
		spellcheck="false"
		required
	/>
	<TextField
		variant="form"
		label="Password"
		name="password"
		type="password"
		autocomplete="current-password"
		error={form?.error}
		required
	/>
	<Button type="submit" size="large">Sign in</Button>
</form>
