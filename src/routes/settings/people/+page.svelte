<script lang="ts">
	import { tick } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { notSent, UNREACHABLE, wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	let { data, form } = $props();

	const uid = $props.id();

	const formatDay = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
	const formatTime = new Intl.DateTimeFormat('en-GB', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit'
	});

	/** The link just made, until it's used or cancelled. */
	let made = $derived(
		form?.made && data.invites.some(({ id }) => id === form.made.id) ? form.made : undefined
	);

	const alreadyStopped = 'That link had already stopped working.';

	/** What the reply to a form has to say. */
	let outcome = $derived.by(() => {
		if (form?.alreadyStopped) return alreadyStopped;
		if (form?.sent === true) return `Invite sent to ${form.to}.`;
		if (form?.sent === false) {
			return `The email to ${form.to} wasn't sent. Copy the link and send it yourself.`;
		}
		return '';
	});

	/**
	 * Read out by screen readers, and shown next to the button that was pressed. Without JavaScript,
	 * it starts from the reply to the form.
	 */
	let status = $derived({ text: outcome });
	let sending = $state(false);
	let invitesHeading: HTMLElement;

	/** A new object every time, so that the same words twice are announced twice. */
	const say = (text: string) => (status = { text });

	const linkField = () => document.getElementById(`${uid}-link`) as HTMLInputElement | null;

	const makeLink = () =>
		enhance(() => async ({ result, update }) => {
			say('');
			if (wasLost(result)) return notSent();
			await update();
			await tick();
			linkField()?.focus();
			linkField()?.select();
		});

	const sendInvite = () =>
		enhance(({ formElement, cancel }) => {
			// The button isn't turned off while it sends, because that would lose the focus.
			if (sending) return cancel();
			sending = true;
			say('');
			return async ({ result, update }) => {
				sending = false;
				if (wasLost(result)) return notSent(UNREACHABLE);
				const sent = result.type === 'success' && result.data?.sent === true;
				// If it wasn't sent, the address stays, to correct it or try again.
				await update({ reset: sent });
				// The same outcome twice has to be announced twice.
				say(outcome);
				await tick();
				if (result.type === 'failure') {
					formElement.querySelector<HTMLElement>('[aria-invalid]')?.focus();
				} else {
					linkField()?.focus();
					linkField()?.select();
				}
			};
		});

	const cancelLink = () =>
		enhance(() => async ({ result }) => {
			if (result.type === 'success') {
				// Not `update`, which would take a link that was just made off the screen.
				await refreshAll();
				say('Link cancelled. It no longer works.');
			} else if (result.type === 'failure') {
				await refreshAll();
				say(alreadyStopped);
			} else if (wasLost(result)) {
				await notSent();
				return;
			} else {
				await applyAction(result);
				return;
			}
			// The button that was pressed has gone, and the focus with it.
			invitesHeading?.focus();
		});

	async function copy() {
		if (!made) return;
		try {
			await navigator.clipboard.writeText(made.link);
			say('Link copied.');
		} catch {
			// Browsers can refuse, and only offer this over HTTPS.
			linkField()?.select();
			say("Your browser didn't allow copying. The link is selected, so copy it yourself.");
		}
	}
</script>

<svelte:head>
	<title>People - Macronaut</title>
</svelte:head>

<PageHeader title="People">
	{#snippet actions()}
		<Button variant="round" href="/settings" label="Back to settings">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

<section aria-labelledby="{uid}-invites">
	<h2 id="{uid}-invites" tabindex="-1" bind:this={invitesHeading}>Invite links</h2>
	<p>
		Whoever opens an invite link can create their own account. A link works once, and expires after
		{data.inviteDays} days.
		{#if data.canEmail}
			Macronaut can email it, or you can copy it and send it yourself.
		{:else}
			Copy it and send it yourself.
		{/if}
	</p>

	{#if made}
		<div class="made">
			<TextField
				variant="form"
				id="{uid}-link"
				label="New invite link"
				hint="Copy it now, because it's only shown once. It works once, and expires {formatTime.format(
					made.expiresAt
				)}."
				value={made.link}
				readonly
				autocomplete="off"
			/>
			<div class="buttons">
				<Button onclick={copy}>Copy link</Button>
			</div>
		</div>
	{/if}

	<p class="status" role="status">
		<!-- Screen readers only announce a change, so each message replaces the element. -->
		{#key status}
			{#if status.text}<span>{status.text}</span>{/if}
		{/key}
	</p>

	{#if data.canEmail}
		<form class="email" method="POST" action="?/email" {@attach sendInvite()}>
			<TextField
				variant="form"
				label="Their email address"
				name="to"
				type="email"
				value={form?.sent ? '' : (form?.to ?? '')}
				autocomplete="off"
				error={form?.problem}
				required
			/>
			<div class="buttons">
				<Button type="submit">{sending ? 'Sending…' : 'Email an invite'}</Button>
			</div>
		</form>
	{/if}

	<form method="POST" action="?/invite" {@attach makeLink()}>
		<Button type="submit" variant={made || data.canEmail ? 'outlined' : 'filled'}>
			{made ? 'Make another link' : 'Make an invite link'}
		</Button>
	</form>

	{#if data.invites.length > 0}
		<h3 id="{uid}-unused">Unused links</h3>
		<ul aria-labelledby="{uid}-unused">
			{#each data.invites as invite (invite.id)}
				<li>
					<ListRow
						title="Made {formatTime.format(invite.createdAt)}"
						detail="Works once. Expires {formatTime.format(invite.expiresAt)}"
					>
						{#snippet end()}
							<form method="POST" action="?/cancel" {@attach cancelLink()}>
								<input type="hidden" name="id" value={invite.id} />
								<Button
									type="submit"
									variant="outlined"
									aria-label="Cancel link made {formatTime.format(invite.createdAt)}"
								>
									Cancel
								</Button>
							</form>
						{/snippet}
					</ListRow>
				</li>
			{/each}
		</ul>
	{:else}
		<p>There are no unused links.</p>
	{/if}
</section>

<section aria-labelledby="{uid}-people">
	<h2 id="{uid}-people">Accounts</h2>
	<ul aria-labelledby="{uid}-people">
		{#each data.people as person (person.id)}
			<li>
				<ListRow
					title={person.username}
					detail="{person.id === data.adminId ? 'You, the admin. ' : ''}Joined {formatDay.format(
						person.createdAt
					)}"
				>
					{#snippet end()}
						{#if person.id !== data.adminId}
							<Button
								variant="outlined"
								href={`/settings/people/${person.id}/remove` as '/settings/people/[id]/remove'}
								aria-label="Remove {person.username}"
							>
								Remove
							</Button>
						{/if}
					{/snippet}
				</ListRow>
			</li>
		{/each}
	</ul>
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

	.status {
		color: var(--color-text);
		font-weight: 600;
	}

	/* Hidden from sight only, because screen readers have to know about it before it changes. */
	.status:empty {
		position: absolute;
	}

	.made,
	.email {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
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
