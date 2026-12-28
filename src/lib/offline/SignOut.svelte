<!-- Who's signed in, a link to change their username, and the ways to sign out. If this person has entries waiting here, it asks before losing them. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import { notSent, UNREACHABLE, wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import { connection } from './connection.svelte.ts';
	import { countUnsent, forgetAccount, sendWaiting } from './send.svelte.ts';
	import { forgetDays } from './store.ts';

	let { account, username }: { account: string; username: string } = $props();

	/** How long the server has to answer, in milliseconds. */
	const WAIT = 10_000;
	/** How long to try sending what's waiting before asking. */
	const SENDING = 3000;

	/** The form that's waiting for an answer, and how many entries it would lose. */
	let asking = $state.raw<{ form: HTMLFormElement; count: number } | null>(null);

	const entries = (count: number) => (count === 1 ? '1 entry' : `${count} entries`);

	const signOut = enhance(async ({ cancel, controller, formElement }) => {
		if (!connection.offline) {
			await Promise.race([sendWaiting(), new Promise((done) => setTimeout(done, SENDING))]);
		}
		// Without storage there's nothing to lose.
		const count = await countUnsent(account).catch(() => 0);
		const agreed = asking?.form === formElement ? asking.count : 0;
		if (count > agreed) {
			cancel();
			asking = { form: formElement, count };
			return;
		}

		const timer = setTimeout(() => {
			// SvelteKit says nothing about a request that's stopped.
			controller.abort();
			notSent(UNREACHABLE);
		}, WAIT);
		return async ({ result, update }) => {
			clearTimeout(timer);
			if (wasLost(result)) return notSent(UNREACHABLE);
			if (result.type !== 'redirect') return update();
			// Only now, because they'd be lost for nothing if signing out had failed.
			await forgetAccount(account).catch(() => {});
			// The reply still names them, so the service worker doesn't know until the next page.
			await forgetDays().catch(() => {});
			// Loaded afresh, so that the browser keeps nothing the person had open.
			location.assign(result.location);
		};
	});
</script>

<Card rows>
	<ListRow title={username} detail="Change username" href="/settings/username">
		{#snippet end()}
			<form method="POST" action="?/signOut" {@attach signOut}>
				<Button type="submit" variant="outlined">Sign out</Button>
			</form>
		{/snippet}
	</ListRow>
	<form class="everywhere" method="POST" action="?/signOutEverywhere" {@attach signOut}>
		<Button type="submit" variant="outlined">Sign out of all devices</Button>
	</form>
</Card>

<!-- Always here, because screen readers only announce changes to an alert they know about. -->
<div class="question" role="alert">
	{#if asking}
		<WarningBox
			title="{entries(asking.count)} on this device {asking.count === 1
				? "hasn't"
				: "haven't"} been sent."
		>
			If you sign out, {asking.count === 1 ? 'it' : 'they'} will be lost.
			<div class="buttons">
				<Button variant="delete" onclick={() => asking?.form.requestSubmit()}>
					Sign out and lose {entries(asking.count)}
				</Button>
				<Button variant="outlined" onclick={() => (asking = null)}>Cancel</Button>
			</div>
		</WarningBox>
	{/if}
</div>

<style>
	.everywhere {
		display: grid;
		padding: var(--space-2) 0;
	}

	.question {
		margin-top: var(--gap-cards);
	}

	.question:not(:has(*)) {
		display: none;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
