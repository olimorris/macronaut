<script lang="ts">
	import Card from '#lib/ui/Card.svelte';
	import Screen from '../connections/Screen.svelte';

	const COFID =
		'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';
	const OGL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
	const FDC = 'https://fdc.nal.usda.gov/';
	const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
</script>

<svelte:head>
	<title>Food data and licences - Macronaut</title>
</svelte:head>

<!-- What the licences of the food data ask for. See ADR 0021 for Open Food Facts'. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<Screen title="Food data and licences" back={{ href: '/settings', label: 'Back to settings' }}>
	<Card as="section">
		<h2>CoFID</h2>
		<p>
			Generic foods come from McCance and Widdowson's
			<a href={COFID} target="_blank" rel="noreferrer">
				Composition of Foods Integrated Dataset (CoFID) 2021
			</a>. Crown copyright. Contains public sector information licensed under the
			<a href={OGL} target="_blank" rel="noreferrer">Open Government Licence v3.0</a>.
		</p>
	</Card>
	<Card as="section">
		<h2>FoodData Central</h2>
		<p>
			US generic foods come from the U.S. Department of Agriculture's
			<a href={FDC} target="_blank" rel="noreferrer">FoodData Central</a>. The data is in the public
			domain, under
			<a href={CC0} target="_blank" rel="noreferrer">CC0 1.0</a>.
		</p>
	</Card>
	<Card as="section">
		<h2>Open Food Facts</h2>
		<p>
			Scanned and searched products contain information from
			<a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">
				Open Food Facts
			</a>. Its database is available under the
			<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
				Open Database License (ODbL)
			</a>, and its contents under the
			<a href="https://opendatacommons.org/licenses/dbcl/1-0/" target="_blank" rel="noreferrer">
				Database Contents License
			</a>.
		</p>
	</Card>
</Screen>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
