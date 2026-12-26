<script lang="ts">
	import { onMount } from 'svelte';
	import { readAppearance, setAppearance, type Appearance } from '#lib/ui/appearance.ts';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import Targets from './Targets.svelte';

	let { data, form } = $props();

	let mainNumberForm: HTMLFormElement;
	let mainNumber = $derived(data.mainNumber);

	// The server can't know the choice, so nothing is selected until the page is in the browser.
	let appearance = $state<Appearance>();

	onMount(() => {
		appearance = readAppearance();
	});
</script>

<svelte:head>
	<title>Settings - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<PageHeader title="Settings">
	{#snippet actions()}
		<Button variant="round" href="/" label="Close settings" class="phone-only">
			<CloseIcon />
		</Button>
	{/snippet}
</PageHeader>

<section>
	<h2>Main number</h2>
	<form
		method="POST"
		action="?/mainNumber"
		bind:this={mainNumberForm}
		{@attach sendForm({ reset: false, onlost: () => (mainNumber = data.mainNumber) })}
	>
		<Switch
			label="Main number"
			name="mainNumber"
			options={[
				{ value: 'left', label: 'Calories left' },
				{ value: 'eaten', label: 'Calories eaten' }
			]}
			bind:value={mainNumber}
			onchange={() => mainNumberForm.requestSubmit()}
		/>
	</form>
	<p>Shown in the ring on Today. Tap the ring to see the other one.</p>
</section>

<section>
	<h2>Appearance</h2>
	<Switch
		label="Appearance"
		options={[
			{ value: 'light', label: 'Light' },
			{ value: 'dark', label: 'Dark' },
			{ value: 'device', label: 'Match device' }
		]}
		bind:value={appearance}
		onchange={setAppearance}
	/>
</section>

<!-- Keyed, so the fields are filled again if "today" turns out to be another day. -->
{#key data.today}
	<Targets
		targets={data.targets}
		problems={form && 'problems' in form ? form.problems : undefined}
		saved={Boolean(form && 'saved' in form)}
	/>
{/key}

{#if data.isAdmin}
	<section>
		<h2>People</h2>
		<p>Invite people, or remove someone's account.</p>
		<div class="buttons">
			<Button variant="outlined" href="/settings/people">Manage people</Button>
		</div>
	</section>
{/if}

<section>
	<h2>Connections</h2>
	<p>
		See which apps and keys can read your log, end them, or make a key for Claude Code or Codex.
	</p>
	<div class="buttons">
		<Button variant="outlined" href="/settings/connections">Manage connections</Button>
	</div>
</section>

<section>
	<h2>Account</h2>
	<p>Signed in as {data.username}.</p>
	<!-- Plain forms, so the browser reloads and keeps nothing the person had open. -->
	<div class="buttons">
		<form method="POST" action="?/signOut">
			<Button type="submit" variant="outlined">Sign out</Button>
		</form>
		<form method="POST" action="?/signOutEverywhere">
			<Button type="submit" variant="outlined">Sign out of all devices</Button>
		</form>
	</div>
</section>

<section>
	<h2>Two-factor sign-in</h2>
	<p>
		{data.twoFactor
			? "It's on. Signing in needs a code as well as your password."
			: "It's off. Turn it on to need a code from an authenticator app as well as your password."}
	</p>
	<div class="buttons">
		<Button variant="outlined" href="/settings/two-factor">
			{data.twoFactor ? 'Manage two-factor' : 'Set up two-factor'}
		</Button>
	</div>
</section>

<Notice />

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 28rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		overflow-wrap: anywhere;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
