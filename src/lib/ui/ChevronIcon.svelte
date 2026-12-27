<script lang="ts">
	import Icon from './Icon.svelte';

	let { direction, size = 18 }: { direction: 'left' | 'right'; size?: number } = $props();
</script>

<Icon name={direction} {size} />
