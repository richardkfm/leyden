import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	MARKET_PROVIDER: {
		description: 'Market data provider. Only "mock" exists so far.',
		schema: (value) => value || 'mock'
	},
	DATABASE_URL: {
		description: 'Postgres connection string. Needed for accounts, saved portfolios and the ranking.',
		schema: optional
	},
	SMTP_URL: {
		description: 'SMTP server for sign-in emails, e.g. smtp://user:pass@host:587. Without it, links are printed to the server log.',
		schema: optional
	},
	MAIL_FROM: {
		description: 'Sender address for sign-in emails.',
		schema: (value) => value || 'Leyden <no-reply@localhost>'
	}
});
