<!-- Adds a weight. It starts on the last one, at the time now. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { localDay } from '#lib/offline/moment.ts';
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import type { WeightUnit } from '#lib/ui/weight.ts';
	import type { Problems } from './form.ts';
	import { typedFrom } from './typed.ts';
	import WeightFields from './WeightFields.svelte';

	interface Props {
		unit: WeightUnit;
		/** The last weight, if there is one. */
		kg?: number;
		/** Now where the person is, as far as the server knows. */
		now: { day: string; time: string };
		problems?: Problems;
		/** Something new each time a weight is saved, which starts the form again. */
		saved?: object;
	}

	let { unit, kg, now, problems, saved }: Props = $props();

	/** What the form filled in itself. Anything else was changed by the person. */
	let filled = untrack(() => ({ typed: typedFrom(unit, kg), now }));

	let typed = $state(untrack(() => typedFrom(unit, kg)));
	let day = $state(untrack(() => now.day));
	let time = $state(untrack(() => now.time));

	function startWeight() {
		filled.typed = typedFrom(unit, kg);
		typed = typedFrom(unit, kg);
	}

	function startTime() {
		const moment = new Date();
		filled.now = { day: localDay(moment), time: moment.toTimeString().slice(0, 5) };
		({ day, time } = filled.now);
	}

	/**
	 * Moves on to the last weight and the time now, but leaves anything that's been changed. A page can
	 * stay open for days, and a weight typed in then is from now.
	 */
	function keepUp() {
		if (JSON.stringify(typed) === JSON.stringify(filled.typed)) startWeight();
		if (day === filled.now.day && time === filled.now.time) startTime();
	}

	onMount(keepUp);

	$effect(() => {
		void [unit, kg];
		untrack(keepUp);
	});

	$effect(() => {
		if (!saved) return;
		untrack(() => {
			startWeight();
			startTime();
		});
	});
</script>

<svelte:document onvisibilitychange={keepUp} />

<form method="POST" action="?/add" onfocusin={keepUp} {@attach sendForm({ reset: false })}>
	<WeightFields bind:typed bind:day bind:time {problems} />
	<Button type="submit" size="large">Save</Button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3-5);
	}
</style>
