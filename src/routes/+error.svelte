<script lang="ts">
	import { page } from '$app/state';
	import OfflinePage from '#lib/offline/OfflinePage.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
</script>

{#if page.error?.offline}
	<OfflinePage />
{:else}
	<PageHeader title={String(page.status)} />
	<p>{page.error?.message}</p>
	<div><Button variant="outlined" href="/">Go to Today</Button></div>
{/if}

<style>
	p {
		margin: 0;
	}
</style>
