<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm, UNREACHABLE } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../CodeField.svelte';

	let { data, form } = $props();

	/** An action's address. A form's action replaces the query, so the way back is added again. */
	const action = (name: string) =>
		data.returnTo ? `?/${name}&${new URLSearchParams({ return: data.returnTo })}` : `?/${name}`;
</script>

<svelte:head>
	<title>{data.needsCode ? 'Enter your code' : 'Sign in'} - Macronaut</title>
</svelte:head>

{#if data.needsCode}
	<PageHeader title="Enter your code" />

	<form method="POST" action={action('code')} {@attach sendForm({ problem: UNREACHABLE })}>
		<CodeField error={form?.error} autofocus />
		<Button type="submit" size="large">Sign in</Button>
	</form>
	<form method="POST" action={action('startAgain')} {@attach sendForm({ problem: UNREACHABLE })}>
		<Button type="submit" variant="outlined">Use a different account</Button>
	</form>
{:else}
	<PageHeader title="Sign in" />

	<form method="POST" action={action('password')} {@attach sendForm({ problem: UNREACHABLE })}>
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
{/if}
