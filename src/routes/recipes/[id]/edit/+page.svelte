<script lang="ts">
	import { resolve } from '$app/paths';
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
		recipe={data.recipe}
		back={resolve('/recipes/[id]', { id: String(data.recipe.id) })}
		message={form?.message}
	/>
{/key}
