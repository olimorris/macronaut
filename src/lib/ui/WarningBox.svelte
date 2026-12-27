<!--
	Something to know before going on: an icon, a bold line and what to do about it. For one that shows
	up after the page has, give it `role="alert"`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon, { type IconName } from './Icon.svelte';

	type Props = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
		title: string;
		icon?: IconName;
		/** What to do. */
		children?: Snippet;
	};

	let { title, icon = 'warning', children, ...rest }: Props = $props();
</script>

<div {...rest} class="box">
	<Icon name={icon} size={20} />
	<div>
		<strong>{title}</strong>
		{@render children?.()}
	</div>
</div>

<style>
	.box {
		display: flex;
		gap: 10px;
		padding: var(--space-3) var(--space-3-5);
		border-radius: var(--radius-tile);
		background: var(--color-warn);
		color: var(--color-text);
		font-size: var(--text-label);
	}

	.box > div {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	strong {
		display: block;
		font-weight: 700;
	}
</style>
