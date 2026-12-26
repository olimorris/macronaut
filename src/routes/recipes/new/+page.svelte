<script lang="ts">
	import { resolve } from '$app/paths';
	import RecipeEditor from '../RecipeEditor.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>New recipe - Macronaut</title>
</svelte:head>

<RecipeEditor title="New recipe" back={resolve('/recipes')} message={form?.message} />
