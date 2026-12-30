<script lang="ts">
	import RecipeEditor from '../../RecipeEditor.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Edit {data.recipe.name} - Macronaut</title>
</svelte:head>

<!-- Keyed, so the fields start again if this page moves to another recipe. -->
{#key data.recipe.id}
	<RecipeEditor
		title="Edit recipe"
		foodUnit={data.foodUnit}
		recipe={data.recipe}
		back="/recipes/{data.recipe.id}"
		message={form?.message}
	/>
{/key}
