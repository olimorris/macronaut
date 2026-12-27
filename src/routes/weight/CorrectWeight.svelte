<!-- Corrects a weight, or deletes it. In a panel on the Weight screen, and on a page of its own. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import type { WeightUnit } from '#lib/ui/weight.ts';
	import type { Problems } from './form.ts';
	import { typedFrom } from './typed.ts';
	import WeightFields from './WeightFields.svelte';
	import type { ShownWeight } from './words.ts';

	interface Props {
		/** To show another weight, make this component again. */
		weight: ShownWeight;
		unit: WeightUnit;
		problems?: Problems;
	}

	let { weight, unit, problems }: Props = $props();

	let typed = $state(untrack(() => typedFrom(unit, weight.kg)));
	let day = $state(untrack(() => weight.day));
	let time = $state(untrack(() => weight.time));
</script>

<div class="correct">
	<form method="POST" action="?/save" {@attach sendForm({ reset: false })}>
		<input type="hidden" name="id" value={weight.id} />
		<WeightFields bind:typed bind:day bind:time kg={weight.kg} {problems} />
		<Button type="submit" size="large">Save</Button>
	</form>

	<!-- Always the Weight screen's, because that's where the Undo shows. -->
	<form method="POST" action="{resolve('/weight')}?/remove" {@attach sendForm({ reset: false })}>
		<input type="hidden" name="id" value={weight.id} />
		<Button type="submit" variant="delete" size="large">Delete</Button>
	</form>
</div>

<style>
	.correct,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3-5);
	}
</style>
