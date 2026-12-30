<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/ui/Button.svelte';
	import { deleteSavedMeal } from '#lib/ui/log.svelte.ts';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import MealEditor from '../MealEditor.svelte';

	let { data, form } = $props();

	let removing = $state(false);

	/** Goes back, where the message has Undo. Without a script, the form does the rest. */
	async function remove(event: SubmitEvent) {
		event.preventDefault();
		const { back, saved } = data;
		removing = true;
		try {
			// Everything is asked for again: resting on Close may have loaded the list already, with the
			// meal still in it. The server made the address.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await deleteSavedMeal(saved, () => goto(back, { refreshAll: true }));
		} finally {
			removing = false;
		}
	}
</script>

<svelte:head>
	<title>{data.saved.name} - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<!-- Keyed, so the fields start again if this page moves to another meal. -->
{#key data.saved.id}
	<MealEditor
		foodUnit={data.foodUnit}
		title="Edit saved meal"
		name={data.saved.name}
		items={data.saved.items}
		action="?/save{data.keep}"
		back={data.back}
		message={form?.message}
	>
		<form method="POST" action="?/delete{data.keep}" onsubmit={remove}>
			<Button type="submit" variant="delete" size="large" disabled={removing}>Delete meal</Button>
		</form>
	</MealEditor>
{/key}

<style>
	form {
		display: flex;
		flex-direction: column;
	}
</style>
