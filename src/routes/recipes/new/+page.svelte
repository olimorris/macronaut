<script lang="ts">
	import RecipeEditor from '../RecipeEditor.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>New recipe - Macronaut</title>
</svelte:head>

<RecipeEditor
	title="New recipe"
	foodUnit={data?.foodUnit}
	back="/foods?show=recipes"
	message={form?.message}
/>
