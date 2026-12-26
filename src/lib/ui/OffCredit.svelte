<!--
	The credit Open Food Facts asks for wherever its data is shown. The links open a new tab, so that
	following one doesn't lose what's being logged.
-->
<script lang="ts">
	interface Props {
		/** Links to this product's page. Without it, the link is to Open Food Facts itself. */
		barcode?: string | null;
	}

	let { barcode }: Props = $props();

	let href = $derived(
		barcode
			? `https://world.openfoodfacts.org/product/${barcode}`
			: 'https://world.openfoodfacts.org'
	);
</script>

<!-- `noreferrer` keeps this install's address from being sent along. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<p>
	Contains information from
	<a {href} target="_blank" rel="noreferrer">Open Food Facts</a>, available under the
	<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
		Open Database License (ODbL)
	</a>.
</p>

<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-small);
		line-height: 1.5;
	}
</style>
