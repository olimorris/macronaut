<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../CodeField.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>{data.needsCode ? 'Enter your code' : 'Sign in'} - Macronaut</title>
</svelte:head>

{#if data.needsCode}
	<PageHeader title="Enter your code" />

	<form method="POST" action="?/code" {@attach sendForm()}>
		<CodeField error={form?.error} autofocus />
		<Button type="submit" size="large">Sign in</Button>
	</form>
	<form method="POST" action="?/startAgain" {@attach sendForm()}>
		<Button type="submit" variant="outlined">Use a different account</Button>
	</form>
{:else}
	<PageHeader title="Sign in" />

	<form method="POST" action="?/password" {@attach sendForm()}>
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
