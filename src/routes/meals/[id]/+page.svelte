<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import MealEditor from '../MealEditor.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>{data.saved.name} - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<!-- Keyed, so the fields start again if this page moves to another meal. -->
{#key data.saved.id}
	<MealEditor
		title="Edit saved meal"
		name={data.saved.name}
		items={data.saved.items}
		action="?/save{data.keep}"
		back={data.back}
		message={form?.message}
	>
		<form method="POST" action="?/delete{data.keep}" {@attach sendForm()}>
			<Button type="submit" variant="delete" size="large">Delete meal</Button>
		</form>
	</MealEditor>
{/key}

<style>
	form {
		display: flex;
		flex-direction: column;
	}
</style>
