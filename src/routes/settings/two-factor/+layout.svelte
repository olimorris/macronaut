<script lang="ts">
	import Notice from '#lib/ui/Notice.svelte';

	let { children } = $props();
</script>

{@render children()}

<Notice />
