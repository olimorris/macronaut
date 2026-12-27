<script lang="ts">
	import { page } from '$app/state';
	import Button from '#lib/ui/Button.svelte';
	import EmptyPage from '#lib/ui/EmptyPage.svelte';
</script>

<svelte:head>
	<title>This app can't connect - Macronaut</title>
</svelte:head>

<EmptyPage icon="warning" title="This app can't connect">
	{page.error?.message} Nothing was shared with it.
	{#snippet buttons()}
		<Button size="large" href="/">Go to Macronaut</Button>
	{/snippet}
</EmptyPage>
