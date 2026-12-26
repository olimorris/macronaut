<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import { notSent, wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../../(auth)/CodeField.svelte';
	import { setupFor } from './setup.ts';

	let { data, form } = $props();

	const formatTime = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});

	/** The address in the browser. The server can't always tell what it is behind a proxy. */
	let openAt = $state<string>();
	onMount(() => {
		openAt = location.origin;
	});

	/** The key just made, until it's ended. */
	let made = $derived(
		form && 'made' in form && data.keys.some(({ id }) => id === form.made?.id)
			? form.made
			: undefined
	);
	let setup = $derived(
		made && setupFor(`${data.origin ?? openAt ?? data.askedAt}/mcp`, made.token)
	);
	let failed = $derived(form && 'problems' in form ? form : undefined);
	let problems = $derived<Partial<Record<'name' | 'password' | 'code', string>>>(
		failed?.problems ?? {}
	);

	/** What just happened, read out by screen readers. */
	let status = $state('');
	let listHeading: HTMLElement;
	let madeHeading = $state<HTMLElement>();

	const makeKey = () =>
		enhance(({ formElement }) => async ({ result, update }) => {
			status = '';
			if (wasLost(result)) return notSent();
			await update();
			await tick();
			const wrong = formElement.querySelector<HTMLElement>('[aria-invalid]');
			(wrong ?? madeHeading)?.focus();
		});

	const endRow = (name: string) =>
		enhance(() => async ({ result }) => {
			if (wasLost(result)) return notSent();
			if (result.type !== 'success' && result.type !== 'failure') {
				await applyAction(result);
				return;
			}
			// Not `update`, which would take a key that was just made off the screen.
			await refreshAll();
			status =
				result.type === 'success'
					? `${name} has ended. It can't read your log any more.`
					: `${name} had already ended.`;
			// The button that was pressed has gone, and the focus with it.
			listHeading?.focus();
		});

	interface Row {
		id: string;
		name: string;
		allows: string[];
		createdAt: Date;
		lastUsedAt: Date | null;
	}

	const describe = ({ allows, createdAt, lastUsedAt }: Row) =>
		[
			...allows,
			`Added ${formatTime.format(createdAt)}`,
			lastUsedAt ? `Last used ${formatTime.format(lastUsedAt)}` : 'Never used'
		].join('. ');
</script>

<svelte:head>
	<title>Connections - Macronaut</title>
</svelte:head>

<PageHeader title="Connections">
	{#snippet actions()}
		<Button variant="round" href="/settings" label="Back to settings">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

{#snippet list(label: string, rows: Row[], action: '?/endConnection' | '?/endKey')}
	<ul aria-label={label}>
		{#each rows as row (row.id)}
			<li>
				<ListRow title={row.name} detail={describe(row)}>
					{#snippet end()}
						<form method="POST" {action} {@attach endRow(row.name)}>
							<input type="hidden" name="id" value={row.id} />
							<Button
								type="submit"
								variant="outlined"
								aria-label="End {row.name}, added {formatTime.format(row.createdAt)}"
							>
								End
							</Button>
						</form>
					{/snippet}
				</ListRow>
			</li>
		{/each}
	</ul>
{/snippet}

<section>
	<h2 tabindex="-1" bind:this={listHeading}>What can read your log</h2>
	<p>
		End anything you don't use or don't recognise. It's refused from its next request. Signing out
		of Macronaut doesn't end these, but a password reset ends them all.
	</p>
	<p class="status" role="status">{status}</p>

	<h3>Apps</h3>
	{#if data.connections.length > 0}
		{@render list('Apps', data.connections, '?/endConnection')}
	{:else}
		<p>No apps are connected.</p>
	{/if}

	<h3>Keys</h3>
	{#if data.keys.length > 0}
		{@render list('Keys', data.keys, '?/endKey')}
	{:else}
		<p>You have no keys.</p>
	{/if}
</section>

{#if made && setup}
	<section>
		<h2 tabindex="-1" bind:this={madeHeading}>Your new key: {made.name}</h2>
		<p>
			<strong>Copy it now, because it's only shown once.</strong> Anyone who has it can read your log
			until you end it.
		</p>
		<CopyText label="Key" text={made.token} copy="Copy key" />

		<h3>Claude Code</h3>
		<p>Run this once, in a terminal. It works in every project.</p>
		<CopyText label="Command" text={setup.claudeCode} copy="Copy Claude Code setup" />

		<h3>Codex</h3>
		<p>
			Run this in a terminal. Codex reads the key from <code>MACRONAUT_KEY</code> each time it runs, so
			add the first line to your shell's startup file too.
		</p>
		<CopyText label="Commands" text={setup.codex} copy="Copy Codex setup" />
		<p>
			Or set <code>MACRONAUT_KEY</code> and add this to <code>~/.codex/config.toml</code> yourself.
		</p>
		<CopyText label="Config" text={setup.codexConfig} copy="Copy Codex config" />
	</section>
{/if}

<section>
	<h2>{made ? 'Make another key' : 'Make a key'}</h2>
	<p>
		For Claude Code, Codex, or any tool that can send a fixed bearer token. What a tool reads is
		sent to whoever runs its AI, such as Anthropic or OpenAI. A key lasts until you end it.
	</p>
	<form class="make" method="POST" action="?/makeKey" {@attach makeKey()}>
		<TextField
			variant="form"
			label="Name"
			hint="So you can tell it apart later, such as Codex on my laptop."
			name="name"
			value={failed?.name}
			maxlength={data.maxNameLength}
			autocomplete="off"
			error={problems.name}
			required
		/>
		<!-- One choice so far, so there's nothing to pick. -->
		{#each data.keyScopes as { scope, allows } (scope)}
			<div class="allows">
				<h3>What it can do</h3>
				<p>{allows.join('. ')}. It's read-only, so it can't add or change anything.</p>
				<input type="hidden" name="scope" value={scope} />
			</div>
		{/each}
		<TextField
			variant="form"
			label="Your password"
			name="password"
			type="password"
			autocomplete="current-password"
			error={problems.password}
			required
		/>
		{#if data.twoFactor}
			<CodeField error={problems.code} />
		{/if}
		<Button type="submit" size="large">Make key</Button>
	</form>
</section>

<Notice />

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 32rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	h3 {
		margin: var(--space-3) 0 0;
		font-size: var(--text-base);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.45;
	}

	strong,
	.status {
		color: var(--color-text);
		font-weight: 600;
	}

	/* Hidden from sight only, because screen readers have to know about it before it changes. */
	.status:empty {
		position: absolute;
	}

	.make {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.allows h3 {
		margin: 0 0 var(--space-2);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Each row is alone in its item, so it leaves its own line out. */
	li + li {
		border-top: 1px solid var(--color-line);
	}

	li {
		overflow-wrap: anywhere;
	}
</style>
