<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import TextField from '#lib/ui/TextField.svelte';
	import Screen from '../connections/Screen.svelte';
	import ProofForm from './ProofForm.svelte';
	import QrCode from './QrCode.svelte';
	import RecoveryCodes from './RecoveryCodes.svelte';
	import SetupKey from './SetupKey.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Two-factor sign-in - Macronaut</title>
</svelte:head>

<Screen title="Two-factor sign-in" back={{ href: '/settings', label: 'Back to settings' }}>
	{#if form?.recoveryCodes || data.on}
		<div class="on">
			<svg
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<circle cx="12" cy="12" r="9" />
				<path d="m8 12.3 2.8 2.7L16 9.5" />
			</svg>
			<p>
				<strong>It's on</strong>
				<span class="small">Signing in needs a code as well as your password</span>
			</p>
		</div>
		{#if form?.recoveryCodes}
			<RecoveryCodes codes={form.recoveryCodes} />
		{:else}
			<section>
				<h2>Recovery codes</h2>
				<p class="quiet">
					You have {data.codesLeft} unused recovery {data.codesLeft === 1 ? 'code' : 'codes'}. Each
					one signs you in once if you lose your phone.
				</p>
			</section>
		{/if}
		<div class="buttons">
			<Button variant="outlined" size="large" href="/settings/two-factor/recovery-codes">
				Make new recovery codes
			</Button>
			<Button variant="delete" size="large" href="/settings/two-factor/turn-off">
				Turn it off
			</Button>
		</div>
	{:else if data.setup}
		<p>Scan this with your authenticator app, or type in the key.</p>
		<QrCode {...data.setup.qrCode} />
		<SetupKey key={data.setup.key} />
		<form method="POST" action="?/turnOn" {@attach sendForm()}>
			<TextField
				variant="form"
				label="Code"
				hint="The six digits the app shows now"
				placeholder="123456"
				name="code"
				inputmode="numeric"
				autocomplete="one-time-code"
				spellcheck="false"
				error={form?.problem}
				required
			/>
			<Button type="submit" size="large">Turn on</Button>
		</form>
	{:else}
		<p>
			Signing in will also need a six-digit code from an authenticator app, such as 1Password.
			Someone who learns your password can't get in with it alone.
		</p>
		<p class="quiet">Devices already signed in stay signed in.</p>
		<ProofForm submit="Set up" action="?/start" withCode={false} problems={form?.problems} />
	{/if}
</Screen>

<style>
	.on {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: var(--space-3-5) var(--space-4);
		border: 2px solid var(--color-main);
		border-radius: var(--radius-button);
		background: var(--color-tint);
	}

	.on svg {
		flex: none;
		color: var(--color-main);
	}

	.on strong,
	.on span {
		display: block;
	}

	.buttons {
		display: grid;
		gap: var(--gap-cards);
	}

	form {
		display: grid;
		gap: var(--gap-sections);
	}
</style>
