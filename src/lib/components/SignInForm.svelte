<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<form class="signin" method="post" action={resolve('/auth/request')}>
	<label>
		Email
		<input type="email" name="email" required autocomplete="email" placeholder="you@example.com" />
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
</style>
