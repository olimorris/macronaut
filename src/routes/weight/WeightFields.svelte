<!-- The weight, day and time, for adding one or correcting it. `form.ts` reads them. -->
<script lang="ts">
	import Icon from '#lib/ui/Icon.svelte';
	import Stepper from '#lib/ui/Stepper.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import { weightFields } from '#lib/ui/weight.ts';
	import type { Problems } from './form.ts';
	import type { Typed } from './typed.ts';

	interface Props {
		typed: Typed;
		day: string;
		time: string;
		/**
		 * The saved weight that's being corrected. It stays exact if the fields still say what it shows
		 * as. Left out for a new weight, which is always saved as the fields say.
		 */
		kg?: number;
		problems?: Problems;
	}

	let {
		typed = $bindable(),
		day = $bindable(),
		time = $bindable(),
		kg,
		problems
	}: Props = $props();

	let fields = $derived(weightFields(typed.unit, kg));
</script>

<input type="hidden" name="unit" value={typed.unit} />
{#if kg !== undefined}
	{#each fields as { name, shown } (name)}
		<input type="hidden" name="shown-{name}" value={shown} />
	{/each}
{/if}

{#if typed.amount !== undefined}
	<div class="amount">
		<Stepper
			label="Weight in {typed.unit}"
			name="weight"
			unit={typed.unit}
			step={0.1}
			bind:value={typed.amount}
		/>
		<!-- Always here, because screen readers only announce changes to an alert they know about. -->
		<div class="error" role="alert">
			{#if problems?.weight}<Icon name="warning" size={18} />{problems.weight}{/if}
		</div>
	</div>
{:else}
	<div class="fields">
		{#each fields as { name, label }, index (name)}
			<TextField
				variant="form"
				{label}
				{name}
				inputmode="decimal"
				autocomplete="off"
				bind:value={typed.boxes[index]}
				error={index === 0 ? problems?.weight : undefined}
			/>
		{/each}
	</div>
{/if}

<div class="fields when">
	<TextField
		variant="form"
		type="date"
		label="Day"
		name="day"
		bind:value={day}
		error={problems?.day}
	/>
	<TextField
		variant="form"
		type="time"
		label="Time"
		name="time"
		bind:value={time}
		error={problems?.time}
	/>
</div>

<style>
	.fields {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		align-items: start;
		gap: var(--space-2);
	}

	/* Wide enough for a whole date, where there isn't room for two equal halves. */
	.when {
		grid-template-columns: minmax(9.75rem, 1fr) minmax(0, 1fr);
	}

	.error {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		margin-top: var(--space-1-5);
		color: var(--color-danger);
		font-size: var(--text-label);
		font-weight: 600;
	}

	.error:not(:has(*)) {
		display: none;
	}
</style>
