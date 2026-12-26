<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import QrCode from './QrCode.svelte';
	import RecoveryCodes from './RecoveryCodes.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Two-factor sign-in - Macronaut</title>
</svelte:head>

<PageHeader title="Two-factor sign-in">
	{#snippet actions()}
		<Button variant="round" href="/settings" label="Back to settings">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

{#if form?.recoveryCodes}
	<p>Two-factor sign-in is on. You'll be asked for a code each time you sign in.</p>
	<RecoveryCodes codes={form.recoveryCodes} />
{:else if data.on}
	<p>It's on. Signing in needs a code as well as your password.</p>
	<p>
		You have {data.codesLeft} unused recovery {data.codesLeft === 1 ? 'code' : 'codes'}. Each one
		signs you in once if you lose your phone.
	</p>
	<Button variant="outlined" href="/settings/two-factor/recovery-codes">
		Make new recovery codes
	</Button>
	<Button variant="outlined" href="/settings/two-factor/turn-off">Turn it off</Button>
{:else if data.setup}
	<p>
		Scan this with an authenticator app, such as 1Password. If you can't scan it, type the key into
		the app instead.
	</p>
	<QrCode {...data.setup.qrCode} />
	<div class="key">
		<h2 id="key">Key</h2>
		<code aria-labelledby="key">{data.setup.key.match(/.{1,4}/g)?.join(' ')}</code>
	</div>
	<form method="POST" action="?/turnOn" {@attach sendForm()}>
		<TextField
			variant="form"
			label="Code"
			hint="The six digits the app shows now. Nothing changes until you enter them."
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
		Signing in will need a six-digit code from an authenticator app, such as 1Password, as well as
		your password. So someone who learns your password can't sign in with it alone.
	</p>
	<p>Devices that are already signed in stay signed in.</p>
	<form method="POST" action="?/start" {@attach sendForm()}>
		<Button type="submit" size="large">Set up</Button>
	</form>
{/if}

<style>
	.key {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	h2 {
		font-size: var(--text-base);
		font-weight: 600;
	}

	/* One tap selects the whole key, for copying it on a phone. */
	code {
		font-size: var(--text-large);
		line-height: 1.6;
		user-select: all;
	}
</style>
