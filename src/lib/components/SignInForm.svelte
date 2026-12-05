<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';

	/** email: what was typed, kept after an error. next: the page to return to after signing in. */
	let { email = '', error = '', next = null }: { email?: string; error?: string; next?: string | null } = $props();

	let input: HTMLInputElement;
	onMount(() => {
		if (error) input.focus();
	});
</script>

<form class="signin" method="post" action={resolve('/auth/request')}>
	{#if error}<p class="error" id="signin-error" role="alert">{error}</p>{/if}
	{#if next}<input type="hidden" name="next" value={next} />{/if}
	<label>
		Email
		<input
			bind:this={input}
			type="email"
			name="email"
			defaultValue={email}
			required
			autocomplete="email"
			placeholder="you@example.com"
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? 'signin-error' : undefined}
		/>
	</label>
	<button class="btn dark" type="submit">Email me a sign-in link</button>
	<p class="meta">No password. Your holdings stay private unless you choose otherwise.</p>
</form>

<style>
	.signin {
		display: flex;
		flex-direction: column;
		gap: 12px;
		max-width: 420px;
	}
	label {
		font-size: var(--t-sm);
		font-weight: 600;
	}
	input {
		display: block;
		width: 100%;
		margin-top: 4px;
	}
	.error {
		color: var(--rust);
		font-weight: 600;
	}
</style>
