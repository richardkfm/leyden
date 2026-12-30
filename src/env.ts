import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	MARKET_PROVIDER: {
		description: 'Market data provider: "mock" (generated, the default) or "alphavantage" (needs ALPHAVANTAGE_API_KEY).',
		schema: (value) => value || 'mock'
	},
	ALPHAVANTAGE_API_KEY: {
		description: 'Alpha Vantage API key, for MARKET_PROVIDER=alphavantage. A free key allows 25 calls a day.',
		schema: optional
	},
	ALPHAVANTAGE_DAILY_CALLS: {
		description: 'Calls a day the refresher may make (default 25, the free limit; 0 reads the cache only). Raise it for a paid key.',
		schema: (value) => {
			const n = Number(value || 25);
			if (!Number.isInteger(n) || n < 0) throw new Error('ALPHAVANTAGE_DAILY_CALLS must be a whole number, 0 or more');
			return n;
		}
	},
	MARKET_CACHE_FILE: {
		description: 'Where the market data cache is kept (default .cache/market.json; a volume in compose).',
		schema: (value) => value || '.cache/market.json'
	},
	PRICE_FILES_DIR: {
		description: 'Folder with iShares holdings files you downloaded, for prices on exchanges Alpha Vantage does not cover (default prices; see prices/README.md).',
		schema: (value) => value || 'prices'
	},
	DATABASE_URL: {
		description: 'Postgres connection string. Needed for accounts, saved portfolios and the ranking.',
		schema: optional
	},
	SMTP_URL: {
		description:
			'SMTP server for sign-in emails, e.g. smtp://user:pass@host:587. Without it, dev and test print links to the server log; elsewhere sign-in is unavailable.',
		schema: optional
	},
	MAIL_FROM: {
		description: 'Sender address for sign-in emails.',
		schema: (value) => value || 'Leyden <no-reply@localhost>'
	}
});
