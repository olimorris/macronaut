<script lang="ts">
	import { tick } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import { notSent, UNREACHABLE, wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { notice } from '#lib/ui/log.svelte.ts';
	import Message, { type Shown } from '#lib/ui/Message.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import Screen from '../connections/Screen.svelte';
	import { dateOf, timeOf } from './when.ts';

	let { data, form } = $props();

	const uid = $props.id();

	/** The link just made, until it's used or cancelled. */
	let made = $derived(
		form?.made && data.invites.some(({ id }) => id === form.made.id) ? form.made : undefined
	);

	const alreadyStopped = 'That link had already stopped working.';

	/** What cancelling a link came to, for the message at the foot of the screen. */
	let cancelled = $state<Shown | null>(null);
	let message = $derived<Shown | null>(
		notice.problem ? { text: notice.problem, problem: true } : cancelled
	);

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
	 * Read out by screen readers, and shown at the top. Without JavaScript, it starts from the reply
	 * to the form.
	 */
	let status = $derived({ text: outcome });
	let sending = $state(false);
	let invitesHeading: HTMLElement;
	let madeHeading = $state<HTMLElement>();

	/** A new object every time, so that the same words twice are announced twice. */
	const say = (text: string) => (status = { text });

	/** Takes away the message at the foot, when it's dismissed or something else is started. */
	function dismiss() {
		cancelled = null;
		notice.problem = null;
	}

	/** Cleared first, so that it's announced even if another cancel has just said the same. */
	async function sayCancelled(text: string) {
		cancelled = null;
		await tick();
		cancelled = { text };
	}

	const makeLink = () =>
		enhance(() => {
			dismiss();
			return async ({ result, update }) => {
				say('');
				if (wasLost(result)) return notSent();
				await update();
				await tick();
				madeHeading?.focus();
			};
		});

	const sendInvite = () =>
		enhance(({ formElement, cancel }) => {
			// The button isn't turned off while it sends, because that would lose the focus.
			if (sending) return cancel();
			sending = true;
			dismiss();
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
					madeHeading?.focus();
				}
			};
		});

	const cancelLink = () =>
		enhance(() => {
			dismiss();
			say('');
			return async ({ result }) => {
				if (result.type === 'success') {
					// Not `update`, which would take a link that was just made off the screen.
					await refreshAll();
					await sayCancelled('Link cancelled. It no longer works.');
				} else if (result.type === 'failure') {
					await refreshAll();
					await sayCancelled(alreadyStopped);
				} else if (wasLost(result)) {
					await notSent();
					return;
				} else {
					await applyAction(result);
					return;
				}
				// The button that was pressed has gone, and the focus with it.
				invitesHeading?.focus();
			};
		});
</script>

<svelte:head>
	<title>People - Macronaut</title>
</svelte:head>

{#snippet makeForm()}
	<form method="POST" action="?/invite" {@attach makeLink()}>
		<Button type="submit" variant={made || data.canEmail ? 'soft' : 'filled'} size="large">
			{#if made}
				Make another link
			{:else}
				{data.canEmail ? 'Make a link instead' : 'Make an invite link'}
			{/if}
		</Button>
	</form>
{/snippet}

<Screen title="People" back={{ href: '/settings', label: 'Back to settings' }}>
	<p class="status" role="status">
		<!-- Screen readers only announce a change, so each message replaces the element. -->
		{#key status}
			{#if status.text}<span>{status.text}</span>{/if}
		{/key}
	</p>

	{#if made}
		<Card as="section">
			<h2 tabindex="-1" bind:this={madeHeading}>Your new invite link</h2>
			<p class="quiet">
				Copy it now, because it's only shown once. It works once, and expires {timeOf(
					made.expiresAt,
					data.now
				)}.
			</p>
			<CopyText label="Invite link" text={made.link} copy="Copy link" main />
		</Card>
	{:else}
		<p>
			Each person has their own log that nobody else can see. An invite {data.canEmail
				? ''
				: 'link '}works once and lasts {data.inviteDays} days.
		</p>
	{/if}

	{#if data.canEmail}
		<section aria-label="Invite someone">
			<form method="POST" action="?/email" {@attach sendInvite()}>
				<TextField
					variant="form"
					label="Email address"
					name="to"
					type="email"
					value={form?.sent ? '' : (form?.to ?? '')}
					autocomplete="off"
					error={form?.problem}
					required
				/>
				<Button type="submit" variant={made ? 'soft' : 'filled'} size="large">
					{sending ? 'Sending…' : 'Email an invite'}
				</Button>
			</form>
			{@render makeForm()}
		</section>
	{:else}
		{@render makeForm()}
	{/if}

	<section>
		<h2 id="{uid}-people">Accounts</h2>
		<Card as="ul" rows aria-labelledby="{uid}-people">
			{#each data.people as person (person.id)}
				<li>
					<ListRow
						title={person.username}
						detail="{person.id === data.adminId ? 'You, the admin. ' : ''}Joined {dateOf(
							person.createdAt,
							data.now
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
		</Card>
	</section>

	<section>
		<h2 id="{uid}-unused" tabindex="-1" bind:this={invitesHeading}>Unused invite links</h2>
		{#if data.invites.length > 0}
			<Card as="ul" rows aria-labelledby="{uid}-unused">
				{#each data.invites as invite (invite.id)}
					<li>
						<ListRow
							title="Made {timeOf(invite.createdAt, data.now)}"
							detail="Works once. Expires {timeOf(invite.expiresAt, data.now)}"
						>
							{#snippet end()}
								<form method="POST" action="?/cancel" {@attach cancelLink()}>
									<input type="hidden" name="id" value={invite.id} />
									<Button
										type="submit"
										variant="outlined"
										aria-label="Cancel the link made {timeOf(invite.createdAt, data.now)}"
									>
										Cancel
									</Button>
								</form>
							{/snippet}
						</ListRow>
					</li>
				{/each}
			</Card>
		{:else}
			<p class="quiet">There are no unused links.</p>
		{/if}
	</section>
</Screen>

<Message {message} ondismiss={dismiss} />

<style>
	.status {
		font-weight: 600;
	}

	/* Hidden from sight only, because screen readers have to know about it before it changes. */
	.status:empty {
		position: absolute;
	}

	form {
		display: grid;
		gap: var(--gap-cards);
	}
</style>
