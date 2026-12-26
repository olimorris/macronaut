<script lang="ts">
	import { page } from '$app/state';
	import Button from '#lib/ui/Button.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
</script>

<svelte:head>
	<title>This app can't connect - Macronaut</title>
</svelte:head>

<PageHeader title="This app can't connect" />

<p>{page.error?.message}</p>
<p>Nothing was shared with it.</p>

<div><Button variant="outlined" href="/">Go to Macronaut</Button></div>

<style>
	p {
		margin: 0;
		max-width: 32rem;
		line-height: 1.45;
	}
</style>
