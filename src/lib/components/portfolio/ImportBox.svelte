<script lang="ts">
	import { tick } from 'svelte';
	import { nHoldings } from '#lib/format.ts';
	import type { PortfolioEdits } from '#lib/portfolio-edits.svelte.ts';

	let { edits, unitWord, hasRows }: { edits: PortfolioEdits; unitWord: string; hasRows: boolean } = $props();

	let prompt: HTMLParagraphElement | undefined = $state();
	let status: HTMLParagraphElement | undefined = $state();
	const pending = $derived(edits.pending);
	const waiting = $derived(pending !== null);

	// When a file waits for a choice, focus goes to the question, not to a button, so Enter replaces nothing.
	$effect(() => {
		if (waiting) void tick().then(() => prompt?.focus());
	});

	function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const f = e.currentTarget.files?.[0];
		if (f) void edits.importFile(f);
		// Clear, so choosing the same file again imports it again.
		e.currentTarget.value = '';
	}

	// The choice box goes away, so focus moves to the line that says what happened.
	async function choose(choice: 'replace' | 'add' | 'cancel') {
		edits.choose(choice);
		await tick();
		status?.focus();
	}
</script>

<div class="import">
	<p class="import-help" id="import-help">
		Import a broker CSV (ticker or name, amount in {unitWord}; amounts marked in another currency are converted). {#if hasRows}You
			can replace your list or add to it.{/if}
	</p>
	<p class="import-help" id="import-tr">
		Trade Republic: in the app, open your profile, then account statements (Kontoauszüge) and Transaktionsexport. Choose the whole
		time since you opened the account; Leyden works out what you hold today. The file stays in this browser.
	</p>
	{#if pending}
		<div class="pending" role="group" aria-label="Import choice" data-testid="import-choice">
			<p tabindex="-1" bind:this={prompt}>Replace your {nHoldings(pending.existing)} with the {nHoldings(pending.incoming)} in this file, or add them to your list?</p>
			<div class="choices">
				<button type="button" class="btn" onclick={() => choose('replace')}>Replace</button>
				<button type="button" class="btn" onclick={() => choose('add')}>Add to them</button>
				<button type="button" class="btn" onclick={() => choose('cancel')}>Cancel</button>
			</div>
		</div>
	{:else}
		<!-- The native input is hidden but still focusable; the label is the visible 44px button. -->
		<label class="btn file">
			Choose a CSV file
			<input
				type="file"
				class="visually-hidden"
				aria-label="Import a broker CSV file"
				aria-describedby="import-help import-tr"
				accept=".csv,.txt,text/csv,text/plain,text/tab-separated-values"
				onchange={pick}
			/>
		</label>
	{/if}
	<p class="meta" role="status" tabindex="-1" bind:this={status} data-testid="import-msg">{edits.message}</p>
</div>

<style>
	.import {
		padding-top: 16px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}
	.import-help {
		font-size: var(--t-sm);
	}
	.pending {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: var(--t-sm);
		background: var(--mark);
		padding: 8px 12px;
		align-self: stretch;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	/* Undo the field styles, which outrank .visually-hidden. */
	.btn.file {
		position: relative;
	}
	.btn.file input {
		width: 1px;
		min-height: 0;
		height: 1px;
		padding: 0;
		border: 0;
		margin: 0;
	}
	.btn.file:focus-within {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
</style>
