<!-- A new key or weight code, shown once, with how to set it up. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import Screen from './Screen.svelte';

	interface Props {
		title: string;
		name: string;
		/** What it's called where it's copied, such as "Key". */
		label: string;
		token: string;
		copy: string;
		/** What someone who has it can do. */
		warning: Snippet;
		/** How to set it up. */
		children: Snippet;
	}

	let { title, name, label, token, copy, warning, children }: Props = $props();

	/** The form that had the focus has gone, and the page may be scrolled down to where it was. */
	function start(node: HTMLElement) {
		node.focus({ preventScroll: true });
		scrollTo(0, 0);
	}
</script>

<Screen {title} back={{ href: '/settings/connections', label: 'Back to connections' }}>
	<div class="warning" tabindex="-1" {@attach start}>
		<WarningBox title="Copy it now, because it's only shown once">
			{@render warning()}
		</WarningBox>
	</div>
	<section>
		<h2>{name}</h2>
		<CopyText {label} text={token} {copy} main />
	</section>
	{@render children()}
	<Button variant="outlined" size="large" href="/settings/connections">Done</Button>
</Screen>

<style>
	.warning {
		border-radius: var(--radius-tile);
	}
</style>
