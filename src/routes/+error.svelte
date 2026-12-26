<script lang="ts">
	import { page } from '$app/state';
	import OfflinePage from '#lib/offline/OfflinePage.svelte';
	import Button from '#lib/ui/Button.svelte';
	import EmptyPage from '#lib/ui/EmptyPage.svelte';
</script>

{#if page.error?.offline}
	<OfflinePage />
{:else}
	<EmptyPage icon="warning" title={String(page.status)}>
		{page.error?.message}
		{#snippet buttons()}
			<Button size="large" href="/">Go to Today</Button>
		{/snippet}
	</EmptyPage>
{/if}
