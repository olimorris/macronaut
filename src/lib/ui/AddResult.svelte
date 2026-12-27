<!-- A food that was found. Pressing anywhere on it opens its amount. -->
<script lang="ts" module>
	/** Such as "148 kcal per 100 g", or "Calories unknown". */
	export const per100 = ({ calories, per }: { calories: number | null; per: 'g' | 'ml' }) =>
		calories === null ? kcal(null) : `${kcal(calories)} per 100 ${per}`;
</script>

<script lang="ts">
	import ChevronIcon from './ChevronIcon.svelte';
	import { foodName } from './food-name.ts';
	import ListRow from './ListRow.svelte';
	import { kcal } from './portion.ts';

	interface Props {
		food: { name: string; brand?: string | null; calories: number | null; per: 'g' | 'ml' };
		onclick: () => void;
	}

	let { food, onclick }: Props = $props();
</script>

<li>
	<ListRow title={foodName(food)} detail={per100(food)} {onclick}>
		{#snippet end()}
			<span class="chevron"><ChevronIcon direction="right" /></span>
		{/snippet}
	</ListRow>
</li>

<style>
	li {
		position: relative;
	}

	/* The chevron isn't in the button, so the button reaches over it. */
	li :global(.words)::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.chevron {
		display: grid;
		color: var(--color-quiet);
	}
</style>
