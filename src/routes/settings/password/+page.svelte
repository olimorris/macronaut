<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../../(auth)/CodeField.svelte';
	import Screen from '../connections/Screen.svelte';

	let { data, form } = $props();

	const uid = $props.id();
</script>

<svelte:head>
	<title>Change password - Macronaut</title>
</svelte:head>

<Screen title="Change password" back={{ href: '/settings', label: 'Back to settings' }}>
	<form method="POST" {@attach sendForm()}>
		<TextField
			variant="form"
			label="Current password"
			name="password"
			type="password"
			autocomplete="current-password"
			error={form?.problems.password}
			required
		/>
		{#if data.twoFactor}
			<CodeField error={form?.problems.code} />
		{/if}
		<TextField
			variant="form"
			label="New password"
			hint="At least 15 characters. A few random words work well."
			name="newPassword"
			type="password"
			autocomplete="new-password"
			minlength={15}
			error={form?.problems.newPassword}
			required
		/>
		<p id="{uid}-ends" class="quiet">
			This device stays signed in. Every other device is signed out, and all your app connections,
			keys and weight codes end, so you'll have to set them up again.
		</p>
		<Button type="submit" size="large" aria-describedby="{uid}-ends">Change password</Button>
	</form>
</Screen>

<Notice />

<style>
	form {
		display: grid;
		gap: var(--gap-sections);
	}
</style>
