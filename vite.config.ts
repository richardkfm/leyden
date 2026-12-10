import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),
			// Also enforces in the browser that the app makes no third-party requests. SvelteKit adds a nonce for its own
			// inline script; inline styles need 'unsafe-inline' for style attributes and Svelte's style: directives.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'connect-src': ['self'],
					'img-src': ['self', 'data:'],
					'style-src': ['self', 'unsafe-inline'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none'],
					'object-src': ['none']
				}
			}
		})
	],
	test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] }
});
