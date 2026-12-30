<!-- Says what was just added, moved or deleted, with a way to undo it, or why it couldn't be. -->
<script lang="ts">
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { notice, undoLastChange } from './log.svelte.ts';
	import Message, { type Shown } from './Message.svelte';

	/**
	 * `day` is the day on screen, to offer the undo of an add to it. `savedMeals` is for a page that
	 * lists them, to offer the undo of deleting one. With neither, only problems show.
	 */
	let {
		day,
		account,
		savedMeals = false
	}: { day?: string; account?: string; savedMeals?: boolean } = $props();

	let change = $derived.by(() => {
		const change = notice.lastChange;
		if (!change || (change.savedMeal ? !savedMeals : change.day !== day)) return null;
		// Not every page says whose log it adds to.
		return change.account === undefined || change.account === account ? change : null;
	});
	let canUndo = $derived(change && (change.onDevice || !connection.offline));

	let message = $derived.by((): Shown | null => {
		const { problem } = notice;
		if (!change) return problem === null ? null : { text: problem, problem: true };
		// A problem is already a whole sentence.
		const said = problem ?? (canUndo ? change.text : `${change.text}.`);
		return {
			text: canUndo ? said : `${said} Undo needs a connection.`,
			undo: canUndo ? undoLastChange : undefined,
			problem: problem !== null
		};
	});

	function dismiss() {
		notice.lastChange = null;
		notice.problem = null;
	}
</script>

<Message {message} ondismiss={dismiss} />
