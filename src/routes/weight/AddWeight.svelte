<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { localDay } from '#lib/offline/moment.ts';
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import type { WeightUnit } from '#lib/ui/weight.ts';
	import type { Problems } from './form.ts';
	import WeightFields from './WeightFields.svelte';

	interface Props {
		unit: WeightUnit;
		/** Now where the person is, as far as the server knows. */
		now: { day: string; time: string };
		problems?: Problems;
		saved?: boolean;
	}

	let { unit, now, problems, saved = false }: Props = $props();

	let filled = untrack(() => now);
	let day = $state(untrack(() => now.day));
	let time = $state(untrack(() => now.time));

	/**
	 * Moves the date and time to now, unless they've been changed. A page can stay open for days, and
	 * a weight typed in then is from now.
	 */
	function keepUp() {
		if (day !== filled.day || time !== filled.time) return;
		start();
	}

	function start() {
		const moment = new Date();
		filled = { day: localDay(moment), time: moment.toTimeString().slice(0, 5) };
		({ day, time } = filled);
	}

	onMount(keepUp);
</script>

<svelte:document onvisibilitychange={keepUp} />

<!-- Saving empties the form, and then Svelte puts what's in the fields back into the values. -->
<form
	method="POST"
	action="?/add"
	onfocusin={keepUp}
	onreset={() => setTimeout(start)}
	{@attach sendForm()}
>
	<WeightFields {unit} bind:day bind:time {problems} />
	<Button type="submit" size="large">Save weight</Button>
	<p role="status">{saved ? 'Weight saved.' : ''}</p>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: 28rem;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
	}

	p:empty {
		display: none;
	}
</style>
