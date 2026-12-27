<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../../(auth)/CodeField.svelte';

	interface Props {
		/** What the button says. */
		submit: string;
		/** How the button looks. */
		variant?: 'filled' | 'delete';
		problems?: { password?: string; code?: string };
	}

	let { submit, variant = 'filled', problems }: Props = $props();
</script>

<!-- Asks for the password and a code before a change to 2FA. -->
<form method="POST" {@attach sendForm()}>
	<TextField
		variant="form"
		label="Password"
		name="password"
		type="password"
		autocomplete="current-password"
		error={problems?.password}
		required
	/>
	<CodeField error={problems?.code} />
	<Button type="submit" {variant} size="large">{submit}</Button>
</form>

<style>
	form {
		display: grid;
		gap: var(--gap-sections);
	}
</style>
