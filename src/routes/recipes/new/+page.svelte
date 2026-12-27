<script lang="ts">
	import RecipeEditor from '../RecipeEditor.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>New recipe - Macronaut</title>
</svelte:head>

<RecipeEditor title="New recipe" back="/foods?show=recipes" message={form?.message} />
