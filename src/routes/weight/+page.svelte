<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { notice } from '#lib/ui/log.svelte.ts';
	import Message, { type Shown } from '#lib/ui/Message.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import { weightParts, weightWithDecimal } from '#lib/ui/weight.ts';
	import WeightChart from '#lib/ui/WeightChart.svelte';
	import AddWeight from './AddWeight.svelte';
	import CorrectWeight from './CorrectWeight.svelte';
	import {
		changeText,
		longDate,
		RANGES,
		rangeStart,
		takenText,
		type Range,
		type ShownWeight
	} from './words.ts';

	const UNDO_LOST = "Couldn't undo. Check your connection, then try again.";
	const RANGE_OPTIONS = (['month', 'quarter', 'year', 'all'] as const).map((value) => ({
		value,
		label: RANGES[value].label
	})) as [Option, Option, Option, Option];
	type Option = { value: Range; label: string };

	let { data, form } = $props();

	let unit = $derived(data.unit);
	let today = $derived(data.now.day);
	let latest = $derived<ShownWeight | undefined>(data.weights[0]);

	let range = $state<Range>('month');
	let from = $derived(rangeStart(range, today));
	let days = $derived(data.chart.filter(({ day }) => day >= from));
	let change = $derived(
		changeText(
			data.weights.filter(({ day }) => day >= from),
			unit,
			today
		)
	);

	let adding = $state(false);
	let correcting = $state.raw<ShownWeight | null>(null);

	/** The last form's mistakes, until a panel opens afresh. */
	let mistakes = $derived(form && 'problems' in form ? form : null);
	/** What Undo puts back, until its message goes. */
	let deleted = $derived(form && 'deleted' in form ? form.deleted : null);
	let notRestored = $derived(Boolean(form && 'notRestored' in form));
	let saved = $derived(form && 'saved' in form ? form : undefined);

	// A form that went through is done with its panel. One with mistakes stays open.
	$effect(() => {
		if (!form || 'problems' in form) return;
		adding = false;
		correcting = null;
	});

	function openAdd() {
		clear();
		adding = true;
	}

	/** Without a script, or to open it in a new tab, a row is a link to the weight's own page. */
	const opens = (weight: ShownWeight) => (row: HTMLElement) => {
		const open = (event: MouseEvent) => {
			if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			event.preventDefault();
			clear();
			correcting = weight;
		};
		row.addEventListener('click', open);
		return () => row.removeEventListener('click', open);
	};

	function clear() {
		mistakes = null;
		notice.problem = null;
	}

	let undoForm = $state<HTMLFormElement>();
	const undo = () => undoForm?.requestSubmit();

	let message = $derived.by((): Shown | null => {
		if (notice.problem) {
			const canUndo = deleted && notice.problem === UNDO_LOST;
			return { text: notice.problem, undo: canUndo ? undo : undefined, problem: true };
		}
		if (notRestored) return { text: "That can't be undone any more.", problem: true };
		if (!deleted) return null;
		const weight = weightWithDecimal(deleted.kg, unit);
		return { text: `Deleted ${weight} from ${longDate(deleted.day, today)}`, undo };
	});

	function dismiss() {
		deleted = null;
		notRestored = false;
		notice.problem = null;
	}

	/** Said to screen readers. Everyone else sees the weights change. */
	let done = $derived.by(() => {
		if (!form) return '';
		if ('saved' in form) return 'Weight saved.';
		if ('corrected' in form) return 'Weight corrected.';
		return 'restored' in form ? 'Weight put back.' : '';
	});
</script>

<svelte:head>
	<title>Weight - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

{#snippet connect()}
	<Button variant="soft" size="large" href="/settings/connections">Connect a scale</Button>
{/snippet}

<!-- The message at the foot of the page is behind an open panel. -->
{#snippet problem()}
	{#if notice.problem}<WarningBox role="alert" title={notice.problem} />{/if}
{/snippet}

<div class="screen">
	<PageHeader title="Weight">
		{#snippet back()}
			<Button variant="round" href="/" label="Back" class="phone-only">
				<ChevronIcon direction="left" size={22} />
			</Button>
		{/snippet}
	</PageHeader>

	<div class="columns">
		{#if latest}
			<div class="weights">
				<div class="latest">
					<p class="figure">
						{#each weightParts(latest.kg, unit) as part, index (part.unit)}
							{(index ? ' ' : '') + part.value} <small>{part.unit}</small>
						{/each}
					</p>
					<p class="quiet">{takenText(latest, today)}. {change}</p>
				</div>

				<Card as="section">
					<h2 class="visually-hidden">Over time</h2>
					<Switch label="How far back" options={RANGE_OPTIONS} bind:value={range} />
					<div class="chart">
						{#if days.length > 0}
							<WeightChart {days} {unit} {today} />
						{:else}
							<p class="none">{RANGES[range].none}</p>
						{/if}
					</div>
				</Card>

				<section>
					<h2>History</h2>
					<Card as="ul" rows>
						{#each data.weights as weight (weight.id)}
							<li {@attach opens(weight)}>
								<ListRow
									title={weightWithDecimal(weight.kg, unit)}
									detail={takenText(weight, today)}
									href={`/weight/${weight.id}` as '/weight/[id]'}
								/>
							</li>
						{/each}
					</Card>
				</section>
			</div>
		{:else}
			<div class="empty">
				<h2>No weights yet</h2>
				<p class="quiet">
					Type one in, or connect a scale to send them by itself. They show here with a chart.
				</p>
				<Button size="large" class="phone-only" onclick={openAdd}>
					<Icon name="plus" />Add weight
				</Button>
				{@render connect()}
			</div>
		{/if}

		<aside class="wide-only">
			<Card as="section">
				<h2>Add weight</h2>
				<AddWeight
					{unit}
					kg={latest?.kg}
					now={data.now}
					problems={mistakes?.on === 'add' ? mistakes.problems : undefined}
					{saved}
				/>
			</Card>
		</aside>
	</div>

	{#if latest}
		<div class="add phone-only">
			<Button variant="soft" size="large" onclick={openAdd}><Icon name="plus" />Add weight</Button>
		</div>
	{/if}
</div>

<Panel bind:open={adding} title="Add weight">
	{@render problem()}
	<AddWeight
		{unit}
		kg={latest?.kg}
		now={data.now}
		problems={mistakes?.on === 'add' ? mistakes.problems : undefined}
	/>
</Panel>

<Panel open={correcting !== null} title="Correct a weight" onclose={() => (correcting = null)}>
	{@render problem()}
	{#if correcting}
		<CorrectWeight
			weight={correcting}
			{unit}
			problems={mistakes?.on === correcting.id ? mistakes.problems : undefined}
		/>
	{/if}
</Panel>

{#if deleted}
	<form
		hidden
		method="POST"
		action="?/restore"
		bind:this={undoForm}
		{@attach sendForm({ problem: UNDO_LOST })}
	>
		<input type="hidden" name="undo" value={deleted.undo} />
	</form>
{/if}

<p class="visually-hidden" role="status">{done}</p>

<div class={['message-place', { 'above-add': latest }]}>
	<Message {message} ondismiss={dismiss} />
</div>

<style>
	/* How far the Add weight button is from the foot of the screen: clear of the round button. */
	.screen,
	.above-add {
		--foot: calc(var(--height-nav) + var(--safe-bottom) + var(--space-5) + var(--space-1));
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) :is(.screen, .above-add) {
		--foot: var(--page-pad-bottom);
	}

	.screen {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.weights,
	section {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		min-width: 0;
	}

	section {
		gap: var(--space-2);
	}

	p {
		margin: 0;
	}

	.latest {
		padding: var(--space-1) var(--space-1) 0;
	}

	.figure {
		font-size: var(--text-figure);
		font-weight: 700;
		letter-spacing: -0.01em;
		line-height: 1;
	}

	small {
		font-size: var(--text-body);
		font-weight: 500;
		letter-spacing: 0;
	}

	.quiet,
	.none {
		color: var(--color-quiet);
	}

	.latest .quiet {
		margin-top: var(--space-1-5);
	}

	.chart {
		margin-top: var(--space-3-5);
	}

	.none {
		display: grid;
		place-items: center;
		min-height: 11rem;
		text-align: center;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		padding: 9rem var(--space-2) var(--space-7);
		text-align: center;
	}

	.empty > :global(.button) {
		width: 100%;
	}

	aside h2 {
		margin-bottom: var(--space-3);
	}

	/* At the foot of the screen, over the weights that scroll past it. */
	.add {
		position: sticky;
		bottom: var(--foot);
		z-index: 1;
		margin-top: auto;
		padding-top: var(--space-4);
	}

	/* Rests just where it sticks, so that a message above it never covers it. */
	:global(:root:has(.bottom-bar):not([data-layout='column'], [data-layout='split'])) .add {
		margin-bottom: calc(-1 * var(--space-1));
	}

	.add > :global(.button) {
		width: 100%;
		box-shadow: 0 0 0 6px var(--color-bg);
	}

	/* Takes no room, or there would be a gap for it under the page. */
	.message-place {
		position: absolute;
	}

	/* Repeated, so that it wins over the message's own place, which is lower. */
	.above-add :global(.place.place.place) {
		bottom: calc(var(--foot) + var(--height-button) + var(--space-3-5));
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) {
			.columns {
				display: grid;
				grid-template-columns: minmax(0, 1fr) 20rem;
				align-items: start;
				gap: var(--gap-sections);
			}

			.screen {
				gap: calc(var(--space-5) + var(--space-1));
			}

			/* There's no button back here to line up with the edge. */
			.screen > :global(header.under) {
				margin-left: 0;
			}

			.empty {
				padding: var(--space-7) var(--space-4);
			}

			.empty > :global(.button) {
				width: auto;
			}

			aside > :global(.card) {
				padding: 18px var(--space-5);
			}

			.above-add :global(.place.place.place) {
				bottom: calc(1.5rem + var(--safe-bottom));
			}
		}
	}
</style>
