<script lang="ts">
	import { onMount } from 'svelte';
	import SignOut from '#lib/offline/SignOut.svelte';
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

	const COFID =
		'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';
	const OGL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';

	let mainNumberForm: HTMLFormElement;
	let mainNumber = $derived(data.mainNumber);

	let weightUnitForm: HTMLFormElement;
	let weightUnit = $derived(data.weightUnit);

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
	<h2>Weight</h2>
	<form
		method="POST"
		action="?/weightUnit"
		bind:this={weightUnitForm}
		{@attach sendForm({ reset: false, onlost: () => (weightUnit = data.weightUnit) })}
	>
		<Switch
			label="Weight"
			name="weightUnit"
			options={[
				{ value: 'kg', label: 'kg' },
				{ value: 'lb', label: 'Pounds' },
				{ value: 'st', label: 'Stone and pounds' }
			]}
			bind:value={weightUnit}
			onchange={() => weightUnitForm.requestSubmit()}
		/>
	</form>
	<p>What your weight is shown and typed in. Weights you've saved don't change.</p>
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
		Apps and keys can read your log and weight, and can add to your log if you allowed it. See which
		you have, end them, or make a key for Claude Code or Codex.
	</p>
	<div class="buttons">
		<Button variant="outlined" href="/settings/connections">Manage connections</Button>
	</div>
</section>

<section>
	<h2>Account</h2>
	<p>Signed in as {data.username}.</p>
	<SignOut account={data.account} />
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

<!-- What the licences of the food data ask for. See ADR 0021 for Open Food Facts'. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<section>
	<h2>Food data</h2>
	<p>
		Generic foods come from McCance and Widdowson's
		<a href={COFID} target="_blank" rel="noreferrer">
			Composition of Foods Integrated Dataset (CoFID) 2021
		</a>. Crown copyright. Contains public sector information licensed under the
		<a href={OGL} target="_blank" rel="noreferrer">Open Government Licence v3.0</a>.
	</p>
	<p>
		Scanned and searched products contain information from
		<a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>.
		Its database is available under the
		<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
			Open Database License (ODbL)
		</a>, and its contents under the
		<a href="https://opendatacommons.org/licenses/dbcl/1-0/" target="_blank" rel="noreferrer">
			Database Contents License
		</a>.
	</p>
</section>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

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

	a {
		color: var(--color-text);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
