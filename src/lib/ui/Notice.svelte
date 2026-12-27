<!-- Says what was just added, moved or deleted, with a way to undo it, or why it couldn't be. -->
<script lang="ts">
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { notice, undoLastAdd } from './log.svelte.ts';
	import Message, { type Shown } from './Message.svelte';

	/** The day on screen, to offer the undo of an add to it. Without one, only problems show. */
	let { day, account }: { day?: string; account?: string } = $props();

	let added = $derived.by(() => {
		const { added } = notice;
		if (added?.day !== day) return null;
		// Not every page says whose log it adds to.
		return added?.account === undefined || added.account === account ? added : null;
	});
	let canUndo = $derived(added && (added.kept || !connection.offline));

	let message = $derived.by((): Shown | null => {
		const { problem } = notice;
		if (!added) return problem === null ? null : { text: problem, problem: true };
		// A problem is already a whole sentence.
		const said = problem ?? (canUndo ? added.text : `${added.text}.`);
		return {
			text: canUndo ? said : `${said} Undo needs a connection.`,
			undo: canUndo ? undoLastAdd : undefined,
			problem: problem !== null
		};
	});

	function dismiss() {
		notice.added = null;
		notice.problem = null;
	}
</script>

<Message {message} ondismiss={dismiss} />
