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
		/** Where the form posts to, if not the page's default action. */
		action?: string;
		/** False for setup, which has no code to ask for yet. */
		withCode?: boolean;
		problems?: { password?: string; code?: string };
	}

	let { submit, variant = 'filled', action, withCode = true, problems }: Props = $props();
</script>

<!-- Asks for the password, and usually a code, before a change to 2FA. -->
<form method="POST" {action} {@attach sendForm()}>
	<TextField
		variant="form"
		label="Password"
		name="password"
		type="password"
		autocomplete="current-password"
		error={problems?.password}
		required
	/>
	{#if withCode}
		<CodeField error={problems?.code} />
	{/if}
	<Button type="submit" {variant} size="large">{submit}</Button>
</form>

<style>
	form {
		display: grid;
		gap: var(--gap-sections);
	}
</style>
