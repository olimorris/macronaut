<script lang="ts">
	import { tick } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	interface Props {
		error?: string;
		autofocus?: boolean;
	}

	let { error, autofocus }: Props = $props();

	const id = $props.id();

	// The server takes either kind in the same field. This changes the label and the phone's keyboard.
	let recovery = $state(false);
	let value = $state('');

	async function switchKind() {
		recovery = !recovery;
		value = '';
		await tick();
		document.getElementById(id)?.focus();
	}
</script>

<div class="code">
	<TextField
		{id}
		variant="form"
		label={recovery ? 'Recovery code' : 'Code'}
		hint={recovery
			? 'One of the codes you saved when you turned on two-factor sign-in.'
			: 'The six digits from your authenticator app.'}
		name="code"
		bind:value
		inputmode={recovery ? 'text' : 'numeric'}
		autocomplete={recovery ? 'off' : 'one-time-code'}
		autocapitalize={recovery ? 'characters' : 'none'}
		spellcheck="false"
		{error}
		{autofocus}
		required
	/>
	<Button variant="outlined" onclick={switchKind}>
		{recovery ? 'Use your authenticator app' : 'Use a recovery code'}
	</Button>
</div>

<style>
	.code {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
</style>
