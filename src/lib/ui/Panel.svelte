<!--
	Slides up over the page. It closes with its X, by tapping the page behind, by dragging it down, and
	with Escape. The page behind can't be used until then, so a message shown there can't be either:
	say what went wrong inside the panel.

	It stays where the layout has the rest of the screen: beside a folding phone's strip, and on the
	right when it's open on its side. What's in it is made again each time it opens.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import CloseIcon from './CloseIcon.svelte';

	interface Props {
		open: boolean;
		title: string;
		/** A quieter line under the title. */
		detail?: string;
		/** Called however it was closed. */
		onclose?: () => void;
		children: Snippet;
	}

	let { open = $bindable(), title, detail, onclose, children }: Props = $props();

	const uid = $props.id();

	/** How far down closes it when it's let go, in pixels. */
	const FAR = 90;
	/** Taps wobble by a few pixels. */
	const WOBBLE = 6;

	let dialog: HTMLDialogElement;
	let panel = $state<HTMLElement>();
	/** The press began on the page behind. One that began on the panel and slid off doesn't close it. */
	let behind = false;
	/** Where a drag started, until it's let go. */
	let from: { x: number; y: number; pointer: number } | null = null;
	/** How far it has been dragged down. Null when it isn't being dragged. */
	let down = $state<number | null>(null);

	$effect(() => {
		if (open) dialog.showModal();
		// This also puts the focus back where it was.
		else dialog.close();
	});

	function closed() {
		from = down = null;
		open = false;
		onclose?.();
	}

	/** These have their own use for a press that moves. */
	const isControl = (target: EventTarget | null) =>
		target instanceof Element && target.closest('button, a, input, select, textarea, label');

	function start(event: PointerEvent) {
		if (event.button !== 0 || from || isControl(event.target) || panel!.scrollTop > 0) return;
		from = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
	}

	function move(event: PointerEvent) {
		if (event.pointerId !== from?.pointer) return;
		const [across, along] = [event.clientX - from.x, event.clientY - from.y];
		if (down === null) {
			if (Math.hypot(across, along) < WOBBLE) return;
			// Sideways or up isn't a drag down, whatever it does next.
			if (along < Math.abs(across)) return void (from = null);
			panel!.setPointerCapture(from.pointer);
		}
		down = Math.max(along, 0);
	}

	function drop(event: PointerEvent) {
		if (event.pointerId !== from?.pointer) return;
		const far = (down ?? 0) > FAR;
		from = down = null;
		if (far) dialog.close();
	}

	function cancel(event: PointerEvent) {
		if (event.pointerId !== from?.pointer) return;
		from = down = null;
	}

	/** Keeps the browser from scrolling with a finger that's dragging the panel. */
	function holdStill(node: HTMLElement) {
		let y = 0;
		const touch = (event: TouchEvent) => (y = event.touches[0].clientY);
		const slide = (event: TouchEvent) => {
			if (from && event.cancelable && event.touches[0].clientY > y) event.preventDefault();
		};
		node.addEventListener('touchstart', touch, { passive: true });
		node.addEventListener('touchmove', slide, { passive: false });
		return () => {
			node.removeEventListener('touchstart', touch);
			node.removeEventListener('touchmove', slide);
		};
	}
</script>

<!-- A keyboard closes it with Escape, which the browser does. -->
<dialog
	bind:this={dialog}
	aria-labelledby="{uid}-title"
	onclose={closed}
	onpointerdown={(event) => (behind = event.target === dialog)}
	onclick={(event) => behind && event.target === dialog && dialog.close()}
>
	{#if open}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={['panel', { dragged: down !== null }]}
			style:translate={down === null ? undefined : `0 ${down}px`}
			bind:this={panel}
			onpointerdown={start}
			onpointermove={move}
			onpointerup={drop}
			onpointercancel={cancel}
			{@attach holdStill}
		>
			<header>
				<div>
					<h2 id="{uid}-title">{title}</h2>
					{#if detail}<p>{detail}</p>{/if}
				</div>
				<Button variant="round" label="Close" onclick={() => dialog.close()}><CloseIcon /></Button>
			</header>
			{@render children()}
		</div>
	{/if}
</dialog>

<style>
	/* As big as the screen, so that a tap beside the panel lands on it. */
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--color-shade);
		color: var(--color-text);
		overflow: hidden;
	}

	dialog[open] {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		animation: fade 0.2s;
	}

	dialog::backdrop {
		background: none;
	}

	:global(:root:has(dialog[open] > .panel)) {
		overflow: hidden;
	}

	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-3-5);
		max-height: calc(100% - var(--safe-top) - var(--space-5));
		padding: 18px calc(var(--page-side) + var(--safe-right))
			max(var(--space-5), calc(var(--safe-bottom) + var(--space-2)))
			calc(var(--page-side) + var(--safe-left));
		border-radius: var(--radius-panel) var(--radius-panel) 0 0;
		background: var(--color-card);
		overflow-y: auto;
		overscroll-behavior: contain;
		transition: translate 0.2s;
		animation: rise 0.25s ease-out;
	}

	.panel.dragged {
		transition: none;
		user-select: none;
	}

	header {
		display: flex;
		gap: var(--space-2);
	}

	header > div {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	/* Level with the title, with its icon at the panel's edge. */
	header > :global(.button) {
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) 0 0;
	}

	h2 {
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: 1.2;
	}

	p {
		margin: var(--space-1) 0 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .panel {
		margin-right: var(--side-column);
		padding-right: var(--page-side);
	}

	:global(:root[data-side='left']) .panel {
		margin-right: 0;
		margin-left: var(--side-column);
	}

	/* Over the right side, so that the day stays in view. */
	:global(:root[data-layout='split']) .panel {
		margin-left: 50vw;
		padding-left: var(--page-side);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .panel {
			width: 100%;
			max-width: 32rem;
			margin: 0 auto;
		}
	}

	@keyframes fade {
		from {
			background: transparent;
		}
	}

	@keyframes rise {
		from {
			translate: 0 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		dialog[open],
		.panel {
			transition: none;
			animation: none;
		}
	}
</style>
