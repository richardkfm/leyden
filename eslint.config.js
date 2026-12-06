import { readFileSync } from 'node:fs';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

/** .gitignore patterns as ESLint ignores, so generated and local folders are never linted. Negations are not used there. */
const gitignored = readFileSync(new URL('.gitignore', import.meta.url), 'utf8')
	.split('\n')
	.map((l) => l.trim())
	.filter((l) => l && !l.startsWith('#') && !l.startsWith('!'))
	// In .gitignore a pattern without an inner slash matches at any depth; a leading slash anchors it to the root.
	.map((l) => (l.startsWith('/') ? l.slice(1) : l.slice(0, -1).includes('/') ? l : '**/' + l));

export default ts.config(
	// .claude/ holds agent worktrees; .rb-*/ are reviewers' build copies.
	{ ignores: [...gitignored, '.claude/', 'docs/', '.rb-*/'] },
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	{ languageOptions: { globals: { ...globals.browser, ...globals.node } } },
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: { parserOptions: { parser: ts.parser } }
	}
);
