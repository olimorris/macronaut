<script lang="ts">
	import FoodForm from '#lib/ui/FoodForm.svelte';
</script>

<svelte:head>
	<title>Create a food - Macronaut</title>
</svelte:head>

<FoodForm
	title="Create a food"
	about="Everyone on this server can find it. Only you can edit it."
	back={{ href: '/foods' }}
	action=""
	submit="Save food"
/>
