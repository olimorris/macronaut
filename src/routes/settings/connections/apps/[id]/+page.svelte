<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import Screen from '../../Screen.svelte';

	let { data, form } = $props();

	const uid = $props.id();
</script>

<svelte:head>
	<title>{data.app.name} - Macronaut</title>
</svelte:head>

<Screen
	title={data.app.name}
	back={{ href: '/settings/connections', label: 'Back to connections' }}
>
	<section>
		<CopyText label="ID" showLabel text={data.app.id} copy="Copy ID" />
		{#if data.mcp}
			<CopyText label="Macronaut's address" showLabel text={data.mcp} copy="Copy address" />
		{/if}
		<p class="quiet">
			The secret was only shown when you added the app. If you've lost it, remove the app and add it
			again.
		</p>
	</section>
	<form id={uid} method="POST" action="?/saveAddress" {@attach sendForm({ reset: false })}>
		<TextField
			variant="form"
			label="Redirect address"
			hint="Copy it from the app. It has to match exactly"
			name="redirectUri"
			value={form?.redirectUri ?? data.app.redirectUri ?? ''}
			inputmode="url"
			autocomplete="off"
			autocapitalize="none"
			spellcheck="false"
			error={form?.problem}
			required
		/>
	</form>
	<p role="status">{form?.saved ? `Saved. Now connect from ${data.app.name}.` : ''}</p>
	{#snippet foot()}
		<Button type="submit" size="large" form={uid}>Save address</Button>
	{/snippet}
</Screen>

<Notice />
