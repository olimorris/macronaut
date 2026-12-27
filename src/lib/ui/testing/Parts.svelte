<!-- Every shared part in its states, for the browser tests, and to look at beside the mockups. -->
<script lang="ts">
	import Button from '../Button.svelte';
	import Card from '../Card.svelte';
	import Chips from '../Chips.svelte';
	import ListRow from '../ListRow.svelte';
	import Message, { type Shown } from '../Message.svelte';
	import PageHeader from '../PageHeader.svelte';
	import Panel from '../Panel.svelte';
	import PlusIcon from '../PlusIcon.svelte';
	import ChevronIcon from '../ChevronIcon.svelte';
	import Stepper from '../Stepper.svelte';
	import Switch from '../Switch.svelte';
	import Tag from '../Tag.svelte';
	import TextField from '../TextField.svelte';
	import WarningBox from '../WarningBox.svelte';

	let amount = $state<number | null>(130);
	let weight = $state<number | null>(78.4);
	let unit = $state('kg');
	let open = $state(false);
	let message = $state.raw<Shown | null>(null);
	let undone = $state(0);

	const undo = () => (undone += 1);
	const AMOUNTS = [
		{ value: 100, label: '100 g' },
		{ value: 130, label: '1 fillet, 130 g' },
		{ value: 260, label: '2 fillets, 260 g' }
	];
</script>

<main>
	<PageHeader title="Shared parts">
		{#snippet back()}
			<Button variant="round" label="Back"><ChevronIcon direction="left" size={22} /></Button>
		{/snippet}
	</PageHeader>

	<WarningBox title="Not saved yet">Two things below need fixing.</WarningBox>
	<Switch
		label="Weight unit"
		options={[
			{ value: 'kg', label: 'kg' },
			{ value: 'lb', label: 'Pounds' },
			{ value: 'st', label: 'Stone and lb' }
		]}
		bind:value={unit}
	/>

	<Card rows>
		<ListRow title="Lentil dal" detail="350 g, 353 kcal" onclick={() => {}}>
			{#snippet end()}
				<Button variant="round" tinted label="Add Lentil dal"><PlusIcon /></Button>
			{/snippet}
		</ListRow>
		<ListRow title="Salmon fillet" detail="130 g, 266 kcal" onclick={() => {}}>
			{#snippet end()}
				<Button variant="round" tinted added label="Added Salmon fillet"><PlusIcon /></Button>
			{/snippet}
		</ListRow>
		<ListRow title="People" detail="3 people, 1 unused invite" href="/settings" />
		<TextField variant="row" label="Calories" unit="kcal" value="2,400" />
		<TextField variant="row" label="Fibre" unit="g" placeholder="Unknown" />
		<TextField
			variant="row"
			label="Salt"
			unit="g"
			value="5l2"
			error="Salt must be a number, such as 5"
		/>
	</Card>

	<Card>
		<Tag icon="sparkle">Added by Claude</Tag>
		<Tag>Estimate</Tag>
	</Card>

	<TextField variant="search" label="Search foods" placeholder="Search foods" />
	<TextField variant="form" label="Brand" hint="Leave it empty if there isn't one." value="Aldi" />
	<TextField variant="form" label="Name" error="Give it a name" />

	<Stepper label="Weight in kg" unit="kg" step={0.1} bind:value={weight} />

	<Button size="large" onclick={() => (open = true)}>Open the panel</Button>
	<Button size="large" disabled>Not available</Button>
	<Button variant="soft" size="large" onclick={() => (message = { text: 'Added Rice', undo })}>
		Add
	</Button>
	<Button variant="outlined" onclick={() => (message = { text: "Couldn't save", problem: true })}>
		Fail
	</Button>
	<Button variant="delete">Delete</Button>

	<p>Undone {undone}. Weight {weight ?? 'none'}. Amount {amount ?? 'none'}.</p>
</main>

<Panel bind:open title="Salmon fillet" detail="205 kcal per 100 g. Last time you had 130 g">
	<Stepper label="Amount in g" unit="g" bind:value={amount} />
	<Chips label="Common amounts" options={AMOUNTS} bind:value={amount} />
	<Button size="large" onclick={() => (open = false)}>Add to dinner</Button>
</Panel>

<Message {message} ondismiss={() => (message = null)} />

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
		padding: var(--page-side) var(--page-side) 10rem;
	}
</style>
