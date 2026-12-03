<script lang="ts">
	import '@fontsource/libre-franklin/400.css';
	import '@fontsource/libre-franklin/600.css';
	import '@fontsource/libre-franklin/700.css';
	import '@fontsource/newsreader/400.css';
	import '@fontsource/newsreader/600.css';
	import '@fontsource/newsreader/700.css';
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>Leyden: who builds the power shift</title>
</svelte:head>

{@render children()}
