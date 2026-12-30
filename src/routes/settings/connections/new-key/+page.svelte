<script lang="ts">
	import { flushSync } from 'svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import { installAddress } from '../address.svelte.ts';
	import Made from '../Made.svelte';
	import MakeForm from '../MakeForm.svelte';
	import { setupFor } from '../setup.ts';

	let { data, form } = $props();

	const GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude-code-and-codex.md';

	/** The one shown when the page was left. Browsers can bring a page back as it was. */
	let left = $state<string>();
	let made = $derived(form?.made?.id === left ? undefined : form?.made);
	let failed = $derived(form?.problems && form);

	const address = installAddress(() => data);
	let setup = $derived(made && setupFor(`${address()}/mcp`, made.token));
	let tool = $state<'claude-code' | 'codex' | 'other'>('claude-code');
</script>

<svelte:head>
	<title>{made ? 'Your new API key' : 'Make an API key'} - Macronaut</title>
</svelte:head>

<svelte:window onpagehide={() => flushSync(() => (left = form?.made?.id))} />

{#if made && setup}
	<Made title="Your new API key" name={made.name} label="Key" token={made.token} copy="Copy key">
		{#snippet warning()}
			Anyone who has it can read your log and weight{made.canAdd ? ', and change your log,' : ''} until
			you end it.
			{#if made.canManage}
				They can also set your goals, create saved meals and recipes, and edit foods. Everyone on
				this Macronaut sees the recipes, and edits to foods you created.
			{/if}
		{/snippet}
		<section>
			<h2>Set it up</h2>
			<Switch
				label="Set it up in"
				options={[
					{ value: 'claude-code', label: 'Claude Code' },
					{ value: 'codex', label: 'Codex' },
					{ value: 'other', label: 'Something else' }
				]}
				bind:value={tool}
			/>
			<!-- All three are always here, so that each keeps saying what was copied. -->
			<div class="tool" hidden={tool !== 'claude-code'}>
				<p class="quiet">Run this once, in a terminal. It works in every project.</p>
				<CopyText label="Command" text={setup.claudeCode} copy="Copy command" />
			</div>
			<div class="tool" hidden={tool !== 'codex'}>
				<p class="quiet">
					Run this in a terminal. Codex reads the key from <code>MACRONAUT_KEY</code> each time it runs,
					so add the first line to your shell's startup file too.
				</p>
				<CopyText label="Commands" text={setup.codex} copy="Copy commands" />
				<p class="quiet">
					Or set <code>MACRONAUT_KEY</code> and add this to <code>~/.codex/config.toml</code> yourself.
				</p>
				<CopyText label="Config" text={setup.codexConfig} copy="Copy config" />
			</div>
			<div class="tool" hidden={tool !== 'other'}>
				<p class="quiet">
					For any tool that can use an MCP server over HTTP. Give it this address, and send this
					header with every request.
				</p>
				<CopyText label="Address" showLabel text={setup.address} copy="Copy address" />
				<CopyText label="Header" showLabel text={setup.header} copy="Copy header" />
			</div>
		</section>
	</Made>
{:else}
	<MakeForm
		title="Make an API key"
		action="?/makeKey"
		button="Make key"
		{data}
		{failed}
		permissions={data.permissions}
	>
		<p class="quiet">
			For Claude Code, Codex, or any tool that sends a bearer token. It lasts until you end it.
		</p>
		<p class="quiet">
			What a tool reads, your weight included, is sent to the company that runs its AI, such as
			Anthropic or OpenAI. That company sees anything it adds too.
		</p>
		<p>
			<a href={GUIDE} target="_blank" rel="noreferrer">How to connect Claude Code or Codex</a>
		</p>
	</MakeForm>
{/if}

<style>
	.tool {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	.tool[hidden] {
		display: none;
	}
</style>
