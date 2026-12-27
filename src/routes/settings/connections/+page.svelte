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
	import PermissionChoice from '#lib/ui/PermissionChoice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../../(auth)/CodeField.svelte';
	import { iftttSetup, setupFor } from './setup.ts';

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
	let address = $derived(data.origin ?? openAt ?? data.askedAt);
	let setup = $derived(made && setupFor(`${address}/mcp`, made.token));
	let failed = $derived(form && 'problems' in form ? form : undefined);

	type Problems = Partial<Record<'name' | 'password' | 'code', string>>;
	let problems = $derived<Problems>(failed?.problems ?? {});

	/** The weight code just made, until it's ended. */
	let madeWeightCode = $derived(
		form &&
			'madeWeightCode' in form &&
			data.weightCodes.some(({ id }) => id === form.madeWeightCode?.id)
			? form.madeWeightCode
			: undefined
	);
	let ifttt = $derived(
		madeWeightCode && iftttSetup(address, madeWeightCode.username, madeWeightCode.token)
	);
	let failedWeightCode = $derived(form && 'weightCode' in form ? form.weightCode : undefined);
	let weightCodeProblems = $derived<Problems>(failedWeightCode?.problems ?? {});

	/** What just happened in each list, read out by screen readers. */
	let status = $state({ log: '', weight: '' });
	let listHeading: HTMLElement;
	let weightCodesHeading: HTMLElement;
	/** The heading of whichever key or weight code was just made. */
	let madeHeading = $state<HTMLElement>();

	const make = () =>
		enhance(({ formElement }) => async ({ result, update }) => {
			status = { log: '', weight: '' };
			if (wasLost(result)) return notSent();
			await update();
			await tick();
			const wrong = formElement.querySelector<HTMLElement>('[aria-invalid]');
			(wrong ?? madeHeading)?.focus();
		});

	const endRow = (name: string, list: keyof typeof status) =>
		enhance(() => async ({ result }) => {
			if (wasLost(result)) return notSent();
			if (result.type !== 'success' && result.type !== 'failure') {
				await applyAction(result);
				return;
			}
			// Not `update`, which would take a key that was just made off the screen.
			await refreshAll();
			const lost =
				list === 'log'
					? "It can't use your log or weight any more."
					: "It can't add weights any more.";
			status = {
				log: '',
				weight: '',
				[list]:
					result.type === 'success' ? `${name} has ended. ${lost}` : `${name} had already ended.`
			};
			// The button that was pressed has gone, and the focus with it.
			(list === 'log' ? listHeading : weightCodesHeading)?.focus();
		});

	interface Row {
		id: string;
		name: string;
		/** Left out for a weight code, which can only do one thing. */
		permission?: string;
		createdAt: Date;
		lastUsedAt: Date | null;
	}

	const describe = ({ permission, createdAt, lastUsedAt }: Row) =>
		[
			permission,
			`Added ${formatTime.format(createdAt)}`,
			lastUsedAt ? `Last used ${formatTime.format(lastUsedAt)}` : 'Never used'
		]
			.filter(Boolean)
			.join('. ');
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

{#snippet list(
	label: string,
	rows: Row[],
	action: '?/endConnection' | '?/endKey' | '?/endWeightCode'
)}
	<ul aria-label={label}>
		{#each rows as row (row.id)}
			<li>
				<ListRow title={row.name} detail={describe(row)}>
					{#snippet end()}
						<form
							method="POST"
							{action}
							{@attach endRow(row.name, action === '?/endWeightCode' ? 'weight' : 'log')}
						>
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
	<h2 tabindex="-1" bind:this={listHeading}>What can use your log and weight</h2>
	<p>
		End anything you don't use or don't recognise. It's refused from its next request. Signing out
		of Macronaut doesn't end these, but a password reset ends them all.
	</p>
	<p class="status" role="status">{status.log}</p>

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
			<strong>Copy it now, because it's only shown once.</strong> Anyone who has it can read your
			log and weight{made.canAdd ? ', and change your log,' : ''} until you end it.
			{#if made.canManage}
				They can also set your goals, create saved meals and recipes, and edit foods. Everyone on
				this Macronaut sees the recipes, and edits to foods you created.
			{/if}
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
		For Claude Code, Codex, or any tool that can send a fixed bearer token. What a tool reads, your
		weight included, is sent to the company that runs its AI, such as Anthropic or OpenAI. That
		company sees anything it adds too. A key lasts until you end it.
	</p>
	<form class="make" method="POST" action="?/makeKey" {@attach make()}>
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
		<PermissionChoice
			legend="What it can do"
			permissions={data.permissions}
			selected={failed?.scope}
		/>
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

<section>
	<h2 tabindex="-1" bind:this={weightCodesHeading}>Weight codes</h2>
	<p>
		A weight code lets a scale send your weight to Macronaut, through a service such as IFTTT. It
		can only add weights. It can't see or change anything. It's refused as soon as you end it, and a
		password reset ends them all.
	</p>
	<p class="status" role="status">{status.weight}</p>
	{#if data.weightCodes.length > 0}
		{@render list('Weight codes', data.weightCodes, '?/endWeightCode')}
	{:else}
		<p>You have no weight codes.</p>
	{/if}
</section>

{#if madeWeightCode && ifttt}
	<section>
		<h2 tabindex="-1" bind:this={madeHeading}>Your new weight code: {madeWeightCode.name}</h2>
		<p>
			<strong>Copy it now, because it's only shown once.</strong> Anyone who has it and your username
			can add weights until you end it.
		</p>
		<CopyText label="Weight code" text={madeWeightCode.token} copy="Copy weight code" />

		<h3>IFTTT</h3>
		<p>
			In IFTTT, choose the Withings trigger "When I have a new weight" and the Webhooks action "Make
			a web request". Then paste each of these into the field with the same name.
		</p>
		<CopyText label="URL" text={ifttt.url} copy="Copy URL" />
		<CopyText label="Method" text={ifttt.method} copy="Copy method" />
		<CopyText label="Content Type" text={ifttt.contentType} copy="Copy content type" />
		<CopyText label="Additional Headers" text={ifttt.headers} copy="Copy headers" />
		<CopyText label="Body" text={ifttt.body} copy="Copy body" />
		<p>
			IFTTT has to be able to reach this address over the internet. It fills in the parts of the
			body in double curly brackets.
		</p>
	</section>
{/if}

<section>
	<h2>{madeWeightCode ? 'Make another weight code' : 'Make a weight code'}</h2>
	<form class="make" method="POST" action="?/makeWeightCode" {@attach make()}>
		<TextField
			variant="form"
			label="Name"
			hint="So you can tell it apart later, such as Bathroom scale."
			name="name"
			value={failedWeightCode?.name}
			maxlength={data.maxNameLength}
			autocomplete="off"
			error={weightCodeProblems.name}
			required
		/>
		<TextField
			variant="form"
			label="Your password"
			name="password"
			type="password"
			autocomplete="current-password"
			error={weightCodeProblems.password}
			required
		/>
		{#if data.twoFactor}
			<CodeField error={weightCodeProblems.code} />
		{/if}
		<Button type="submit" size="large">Make weight code</Button>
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
