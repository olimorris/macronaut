<!-- Above a day's meals: what's waiting for a connection, and what couldn't be saved. -->
<script lang="ts">
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import WarningBox from './WarningBox.svelte';

	let { account, day, offline }: { account: string; day: string; offline: boolean } = $props();

	let mine = $derived(entriesOf(account).filter((entry) => entry.day === day));
	let waiting = $derived(offline ? mine.filter(({ state }) => state === 'waiting').length : 0);
	let refused = $derived(mine.filter(({ state }) => state === 'refused'));
</script>

{#if waiting > 0}
	<WarningBox
		role="status"
		icon="offline"
		title="No connection. {waiting === 1 ? '1 food' : `${waiting} foods`} waiting to send"
	>
		{waiting === 1 ? 'It sends by itself' : 'They send by themselves'} when you're back online.
	</WarningBox>
{/if}

{#if refused.length === 1}
	<WarningBox
		role="alert"
		title="{refused[0].values.name ?? 'Typed-in calories'} couldn't be saved"
	>
		It's still on this device. Send it again, or discard it.
	</WarningBox>
{:else if refused.length > 1}
	<WarningBox role="alert" title="{refused.length} foods couldn't be saved">
		They're still on this device. Send them again, or discard them.
	</WarningBox>
{/if}
