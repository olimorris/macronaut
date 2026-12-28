<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import Screen from '../connections/Screen.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Change username - Macronaut</title>
</svelte:head>

<Screen title="Change username" back={{ href: '/settings', label: 'Back to settings' }}>
	<form method="POST" {@attach sendForm()}>
		<TextField
			variant="form"
			label="Username"
			hint="You'll sign in with the new one. Your email still works if you gave one."
			name="username"
			value={form?.username ?? data.username}
			autocomplete="username"
			autocapitalize="none"
			spellcheck="false"
			error={form?.problem}
			required
		/>
		<Button type="submit" size="large">Save username</Button>
	</form>
</Screen>

<Notice />

<style>
	form {
		display: grid;
		gap: var(--gap-sections);
	}
</style>
