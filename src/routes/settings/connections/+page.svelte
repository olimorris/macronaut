<script lang="ts">
	import { tick } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { lostConnection } from '#lib/offline/connection.svelte.ts';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import { wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import Screen from './Screen.svelte';
	import { exactly, recently } from './when.ts';

	let { data } = $props();

	const CLAUDE_GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude.md';
	const CHATGPT_GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-chatgpt.md';
	const GEMINI_GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-gemini.md';
	const OTHER_GUIDE =
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md';

	/** `added` is an app the person added, which is removed. The rest are ended. */
	type Kind = 'app' | 'added' | 'key' | 'scale';
	type Row = (typeof data)['keys'][number];
	type AddedApp = (typeof data)['addedApps'][number];
	/** What the panel needs to know about any of them. `loses` is only for what's ended. */
	interface Ending {
		id: string;
		name: string;
		createdAt: Date;
		loses?: string;
	}

	const ACTIONS = {
		app: '?/endConnection',
		added: '?/removeApp',
		key: '?/endKey',
		scale: '?/endWeightCode'
	};
	/** How to undo it, which nothing here can. */
	const AGAIN = {
		added: "This can't be undone. To use it again, add it again and enter a new ID and secret.",
		app: 'To use it again, you have to connect it again.',
		key: "This can't be undone. To use the tool again, you have to make a new key.",
		scale: "This can't be undone. To use the scale again, you have to make a new weight code."
	};

	let empty = $derived(
		!data.connections.length && !data.addedApps.length && !data.keys.length && !data.scales.length
	);

	/** What the panel asks about. It's kept while the panel closes. */
	let ending = $state.raw<{ kind: Kind; row: Ending }>();
	let verb = $derived(ending?.kind === 'added' ? 'Remove' : 'End');
	let asking = $state(false);
	let sending = $state(false);
	/** Said in the panel, because it covers everything else. */
	let problem = $state('');

	/** What just happened, read out by screen readers. */
	let status = $state('');
	const headings: Partial<Record<Kind, HTMLElement>> = $state({});
	let nothing = $state<HTMLElement>();

	function ask(kind: Kind, row: Ending) {
		ending = { kind, row };
		problem = status = '';
		asking = true;
	}

	const end = ({ kind, row }: { kind: Kind; row: Ending }) =>
		enhance(() => {
			sending = true;
			problem = '';
			return async ({ result }) => {
				sending = false;
				if (wasLost(result)) {
					problem = `${row.name} hasn't been ${kind === 'added' ? 'removed' : 'ended'}`;
					await lostConnection();
					return;
				}
				asking = false;
				if (result.type !== 'success' && result.type !== 'failure') {
					await applyAction(result);
					return;
				}
				await refreshAll();
				const done = result.type === 'success';
				if (kind === 'added') {
					status = done ? `${row.name} has been removed.` : `${row.name} had already been removed.`;
				} else {
					status = done
						? `${row.name} has ended. It can't ${row.loses} any more.`
						: `${row.name} had already ended.`;
				}
				await tick();
				// The button that was pressed has gone, and the focus with it.
				(nothing ?? headings[kind])?.focus();
			};
		});

	const describe = ({ can, createdAt, lastUsedAt }: Row) => [
		can,
		`Added ${exactly(createdAt)}`,
		lastUsedAt ? `Last used ${recently(lastUsedAt, data.now)}` : 'Never used'
	];

	function describeAdded({ createdAt, needsAddress, connected }: AddedApp) {
		const state = needsAddress
			? 'It still needs its redirect address'
			: connected
				? 'Connected'
				: 'Not connected';
		return [`Added ${exactly(createdAt)}`, state];
	}
</script>

<svelte:head>
	<title>Connections - Macronaut</title>
</svelte:head>

{#snippet list(kind: Kind, title: string, rows: Row[], none: string)}
	<h2 tabindex="-1" bind:this={headings[kind]}>{title}</h2>
	{#if rows.length > 0}
		<Card as="ul" rows aria-label={title}>
			{#each rows as row (row.id)}
				<li>
					<ListRow title={row.name} lines={describe(row)}>
						{#snippet end()}
							<Button
								variant="outlined"
								aria-haspopup="dialog"
								aria-label="End {row.name}, added {exactly(row.createdAt)}"
								onclick={() => ask(kind, row)}
							>
								End
							</Button>
						{/snippet}
					</ListRow>
				</li>
			{/each}
		</Card>
	{:else}
		<p class="quiet">{none}</p>
	{/if}
{/snippet}

{#snippet added()}
	<h2 tabindex="-1" bind:this={headings.added}>Apps you added</h2>
	{#if data.addedApps.length > 0}
		<Card as="ul" rows aria-label="Apps you added">
			{#each data.addedApps as app (app.id)}
				<li class="added">
					<ListRow title={app.name} lines={describeAdded(app)}>
						{#snippet end()}
							<Button
								variant="outlined"
								aria-haspopup="dialog"
								aria-label="Remove {app.name}, added {exactly(app.createdAt)}"
								onclick={() => ask('added', app)}
							>
								Remove
							</Button>
						{/snippet}
					</ListRow>
					<a
						class="address"
						href={resolve(`/settings/connections/apps/${app.id}` as '/')}
						aria-label="{app.needsAddress ? 'Add' : 'Change'} the redirect address of {app.name}"
					>
						{app.needsAddress ? 'Add its redirect address' : 'Change its redirect address'}
					</a>
				</li>
			{/each}
		</Card>
	{:else}
		<p class="quiet">You haven't added any.</p>
	{/if}
{/snippet}

<Screen title="Connections" back={{ href: '/settings', label: 'Back to settings' }}>
	<p class="status" role="status">{status}</p>
	{#if empty}
		<div class="nothing">
			<h2 tabindex="-1" bind:this={nothing}>Nothing is connected</h2>
			<p class="quiet">
				Tell Claude, ChatGPT or Gemini what you ate and it logs it for you, or make a key for Claude
				Code or Codex.
			</p>
			<a class="guide" href={CLAUDE_GUIDE} target="_blank" rel="noreferrer">
				How to connect Claude
			</a>
			<a class="guide second" href={CHATGPT_GUIDE} target="_blank" rel="noreferrer">
				How to connect ChatGPT
			</a>
			<a class="guide second" href={GEMINI_GUIDE} target="_blank" rel="noreferrer">
				How to connect Gemini
			</a>
			<Button variant="soft" size="large" href="/settings/connections/new-app">
				Add another app
			</Button>
			<a href={OTHER_GUIDE} target="_blank" rel="noreferrer">How to connect another app</a>
			<Button variant="soft" size="large" href="/settings/connections/new-key">
				Make an API key
			</Button>
			<Button variant="soft" size="large" href="/settings/connections/new-scale">
				Add a scale
			</Button>
		</div>
	{:else}
		<p>
			These can use your log and weight. End anything you don't use or don't recognise. It's refused
			from its next request.
		</p>
		<section>
			{@render list('app', 'Apps', data.connections, 'No apps are connected.')}
			<a class="more" href={CLAUDE_GUIDE} target="_blank" rel="noreferrer">How to connect Claude</a>
			<a class="more" href={CHATGPT_GUIDE} target="_blank" rel="noreferrer">
				How to connect ChatGPT
			</a>
			<a class="more" href={GEMINI_GUIDE} target="_blank" rel="noreferrer">How to connect Gemini</a>
		</section>
		<section>
			{@render added()}
			<Button variant="soft" size="large" href="/settings/connections/new-app">
				Add another app
			</Button>
			<a class="more" href={OTHER_GUIDE} target="_blank" rel="noreferrer">
				How to connect another app
			</a>
		</section>
		<section>
			{@render list('key', 'API keys', data.keys, 'You have no API keys.')}
			<Button size="large" href="/settings/connections/new-key">Make an API key</Button>
		</section>
		<section>
			{@render list('scale', 'Scale', data.scales, 'No scale is connected.')}
			<Button variant="soft" size="large" href="/settings/connections/new-scale">
				Add a scale
			</Button>
		</section>
		<p class="quiet small">
			Signing out doesn't end these. Resetting your password ends them all, and removes the apps you
			added.
		</p>
	{/if}
</Screen>

<Panel
	bind:open={asking}
	title="{verb} {ending?.row.name}?"
	detail={ending && `Added ${exactly(ending.row.createdAt)}`}
>
	{#if ending}
		<p>
			{#if ending.kind === 'added'}
				It and its connections are deleted, so it can't read or change anything.
			{:else}
				It won't be able to {ending.row.loses} any more.
			{/if}
			{AGAIN[ending.kind]}
		</p>
		{#if problem}
			<WarningBox title={problem} role="alert">Check your connection, then try again.</WarningBox>
		{/if}
		<form method="POST" action={ACTIONS[ending.kind]} {@attach end(ending)}>
			<input type="hidden" name="id" value={ending.row.id} />
			<Button variant="outlined" size="large" onclick={() => (asking = false)}>Cancel</Button>
			<Button type="submit" variant="delete" size="large" disabled={sending}>{verb}</Button>
		</form>
	{/if}
</Panel>

<style>
	.status {
		font-weight: 600;
	}

	/* Hidden from sight only, because screen readers have to know about it before it changes. */
	.status:empty {
		position: absolute;
	}

	li {
		min-width: 0;
	}

	/* The row's line would cut its link off from it. */
	.added :global(.row) {
		border-bottom: 0;
	}

	/* Only as wide as its words, and tall enough to tap. */
	.address {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
	}

	.nothing {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: 5.625rem var(--space-6) var(--space-10);
		text-align: center;
	}

	/* As a large Button, which can only lead to Macronaut's own pages. */
	.guide {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--height-button);
		padding: var(--space-1) var(--space-4);
		border-radius: var(--radius-button);
		background: var(--color-add);
		color: var(--color-onadd);
		font-size: var(--text-button);
		font-weight: 700;
		text-decoration: none;
	}

	/* Soft, because a screen has one filled button. */
	.second {
		background: var(--color-tint);
		color: var(--color-main);
	}

	/* Only as wide as its words, so the space beside them isn't a link. */
	.more {
		align-self: flex-start;
	}

	form {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}

	p {
		margin: 0;
	}
</style>
