<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import SignOut from '#lib/offline/SignOut.svelte';
	import { readAppearance, setAppearance, type Appearance } from '#lib/ui/appearance.ts';
	import Card from '#lib/ui/Card.svelte';
	import { notSent, wasLost } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { notice } from '#lib/ui/log.svelte.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import Version from '#lib/ui/Version.svelte';
	import Targets from './Targets.svelte';

	let { data, form } = $props();

	const GUIDE = 'https://github.com/olimorris/macronaut/blob/main/docs/guide/README.md';

	let mainNumberForm: HTMLFormElement;
	let mainNumber = $derived(data.mainNumber);
	/** What the server has. The reply to a save says so before the page's data has loaded again. */
	let savedMainNumber = $derived(data.mainNumber);

	let weightUnitForm: HTMLFormElement;
	let weightUnit = $derived(data.weightUnit);
	let savedWeightUnit = $derived(data.weightUnit);

	let foodUnitForm: HTMLFormElement;
	// Changing the country can change this, until one is picked.
	let foodUnit = $derived(data.foodUnit);
	let savedFoodUnit = $derived(data.foodUnit);

	let countryForm: HTMLFormElement;
	let country = $derived(data.country);
	let savedCountry = $derived(data.country);

	/** How long the server has to answer, in milliseconds. */
	const WAIT = 10_000;

	/**
	 * Sends a switch when it's tapped. `sending` returns what to do once the server has saved the
	 * choice, and what to do if it can't be reached.
	 */
	const sendChoice = (sending: () => { saved: () => void; lost: () => void }) =>
		enhance(({ controller }) => {
			const { saved, lost } = sending();
			const goBack = () => {
				lost();
				return notSent();
			};
			notice.problem = null;
			const timer = setTimeout(() => {
				// SvelteKit says nothing about a request that's stopped.
				controller.abort();
				goBack();
			}, WAIT);
			return async ({ result, update }) => {
				clearTimeout(timer);
				if (wasLost(result)) return goBack();
				if (result.type === 'success') saved();
				await update({ reset: false });
			};
		});

	const sendWeightUnit = sendChoice(() => {
		const sent = weightUnit;
		return {
			saved: () => (savedWeightUnit = sent),
			lost: () => (weightUnit = savedWeightUnit)
		};
	});
	const sendFoodUnit = sendChoice(() => {
		const sent = foodUnit;
		return {
			saved: () => (savedFoodUnit = sent),
			lost: () => (foodUnit = savedFoodUnit)
		};
	});
	const sendCountry = sendChoice(() => {
		const sent = country;
		return {
			saved: () => (savedCountry = sent),
			lost: () => (country = savedCountry)
		};
	});
	const sendMainNumber = sendChoice(() => {
		const sent = mainNumber;
		return {
			saved: () => (savedMainNumber = sent),
			lost: () => (mainNumber = savedMainNumber)
		};
	});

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

<div class="screen">
	<div class="top"><PageHeader title="Settings" /></div>

	<!-- In the order of a phone. The grid puts them in two columns on desktop. -->
	<div class="groups">
		<div class="targets">
			<!-- Keyed, so the fields are filled again if "today" turns out to be another day. -->
			{#key data.today}
				<Targets
					targets={data.targets}
					problems={form && 'problems' in form ? form.problems : undefined}
					saved={Boolean(form && 'saved' in form)}
				/>
			{/key}
		</div>

		<div class="choices">
			<section>
				<h2>Weight unit</h2>
				<form
					method="POST"
					action="?/weightUnit"
					bind:this={weightUnitForm}
					{@attach sendWeightUnit}
				>
					<Switch
						label="Weight unit"
						name="weightUnit"
						options={[
							{ value: 'kg', label: 'kg' },
							{ value: 'lb', label: 'Pounds' },
							{ value: 'st', label: 'Stone and lb' }
						]}
						bind:value={weightUnit}
						onchange={() => weightUnitForm.requestSubmit()}
					/>
				</form>
			</section>

			<section>
				<h2>Food amounts</h2>
				<form method="POST" action="?/foodUnit" bind:this={foodUnitForm} {@attach sendFoodUnit}>
					<Switch
						label="Food amounts"
						name="foodUnit"
						options={[
							{ value: 'g', label: 'Grams' },
							{ value: 'oz', label: 'Ounces' }
						]}
						bind:value={foodUnit}
						onchange={() => foodUnitForm.requestSubmit()}
					/>
				</form>
			</section>

			<section>
				<h2>Country</h2>
				<form method="POST" action="?/country" bind:this={countryForm} {@attach sendCountry}>
					<Switch
						label="Country"
						name="country"
						options={[
							{ value: 'uk', label: 'UK' },
							{ value: 'us', label: 'US' },
							{ value: 'other', label: 'Other' }
						]}
						bind:value={country}
						onchange={() => countryForm.requestSubmit()}
					/>
				</form>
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

			<section>
				<h2>Main number on Today</h2>
				<form
					method="POST"
					action="?/mainNumber"
					bind:this={mainNumberForm}
					{@attach sendMainNumber}
				>
					<Switch
						label="Main number on Today"
						name="mainNumber"
						options={[
							{ value: 'left', label: 'Calories left' },
							{ value: 'eaten', label: 'Calories eaten' }
						]}
						bind:value={mainNumber}
						onchange={() => mainNumberForm.requestSubmit()}
					/>
				</form>
				<p>Tap the bowl to see the other one.</p>
			</section>
		</div>

		<div class="pages">
			<Card as="ul" rows aria-label="More settings">
				<li><ListRow title="Password" href="/settings/password" /></li>
				<li>
					<ListRow
						title="Two-factor sign-in"
						detail={data.twoFactor ? 'On' : 'Off'}
						href="/settings/two-factor"
					/>
				</li>
				{#if data.people}
					<li><ListRow title="People" detail={data.people} href="/settings/people" /></li>
				{/if}
				<li>
					<ListRow title="Connections" detail={data.connected} href="/settings/connections" />
				</li>
				<li><ListRow title="Export your data" href="/settings/export" /></li>
				<li>
					<ListRow
						title="Food data and licences"
						detail="CoFID, FoodData Central and Open Food Facts"
						href="/settings/food-data"
					/>
				</li>
				<li><ListRow title="Help" href={GUIDE} /></li>
			</Card>
		</div>

		<div class="account">
			<SignOut account={data.account} username={data.username} />
		</div>
	</div>

	<div class="foot">
		<Version />
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<p class="credit">
			Built by <a href="https://go.olimorris.dev/me" target="_blank" rel="noreferrer">Oli Morris</a>
			·
			<a href="https://buymeacoffee.com/olimorris" target="_blank" rel="noreferrer">
				Buy me a coffee
			</a>
		</p>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</div>
</div>

<Notice />

<style>
	.screen {
		width: 100%;
		max-width: 32rem;
	}

	/* As tall as in the mockups, with the first heading right below. */
	.top {
		display: grid;
		align-items: center;
		min-height: 3.5rem;
		margin-top: calc(-1 * var(--page-pad-top));
	}

	.groups,
	.choices {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gap-sections);
	}

	.foot {
		margin-top: var(--gap-sections);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	.credit {
		margin-top: var(--space-2);
		font-size: var(--text-tiny);
	}

	.credit a {
		color: inherit;
	}

	.credit a:hover {
		color: var(--color-text);
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	/* Open on its side, it stays left of the fold. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--safe-left) - var(--page-pad-left) - var(--page-pad-right));
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .top {
			min-height: 3.25rem;
			margin: 0 0 var(--space-4);
		}
	}

	/* Below this there's no room for two columns beside the sidebar. */
	@media (min-width: 1024px) {
		:global(:where(:root:not([data-layout='split']))) {
			.screen {
				max-width: none;
			}

			/* The middle row takes up the difference in height, so neither column has a gap in it. */
			.groups {
				grid-template: auto 1fr auto / repeat(2, minmax(0, 1fr));
				align-items: start;
			}

			.targets {
				grid-area: 1 / 1 / span 2;
			}

			.choices {
				grid-area: 1 / 2;
			}

			.pages {
				grid-area: 3 / 1;
			}

			.account {
				grid-area: 2 / 2 / span 2;
			}
		}
	}
</style>
