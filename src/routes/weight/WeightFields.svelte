<!-- The weight, date and time, for adding one or correcting it. `form.ts` reads them. -->
<script lang="ts">
	import TextField from '#lib/ui/TextField.svelte';
	import { weightFields, type WeightUnit } from '#lib/ui/weight.ts';
	import type { Problems } from './form.ts';

	interface Props {
		unit: WeightUnit;
		/** The saved weight, when there is one. */
		kg?: number;
		day: string;
		time: string;
		problems?: Problems;
	}

	let { unit, kg, day = $bindable(), time = $bindable(), problems }: Props = $props();

	let fields = $derived(weightFields(unit, kg));
</script>

<input type="hidden" name="unit" value={unit} />
<div class="pair">
	{#each fields as { name, label, shown }, index (name)}
		<input type="hidden" name="shown-{name}" value={shown} />
		<div>
			<TextField
				variant="form"
				{label}
				{name}
				inputmode="decimal"
				autocomplete="off"
				value={shown}
				error={index === 0 ? problems?.weight : undefined}
			/>
		</div>
	{/each}
</div>
<div class="pair when">
	<div>
		<TextField
			variant="form"
			type="date"
			label="Date"
			name="day"
			bind:value={day}
			error={problems?.day}
		/>
	</div>
	<div>
		<TextField
			variant="form"
			type="time"
			label="Time"
			name="time"
			bind:value={time}
			error={problems?.time}
		/>
	</div>
</div>

<style>
	.pair {
		display: flex;
		gap: var(--space-3);
	}

	.pair > div {
		flex: 1;
		min-width: 0;
	}

	/* One above the other on a screen too narrow to show a whole date beside the time. */
	.when {
		flex-wrap: wrap;
	}

	.when > div {
		flex-basis: 9.5rem;
	}
</style>
