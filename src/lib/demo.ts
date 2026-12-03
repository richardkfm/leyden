// A made-up portfolio to try the page with. Tickers come from data/companies.csv; amounts in euros.
import { OTHER, type Holding } from './domain/lookthrough.ts';

export const DEMO_CURRENCY = 'EUR';

export const DEMO_HOLDINGS: readonly Holding[] = [
	{ ticker: 'NEE', amount: 2000 },
	{ ticker: 'ICLN', amount: 3000 },
	{ ticker: 'VWS', amount: 1500 },
	{ ticker: 'ORSTED', amount: 1200 },
	{ ticker: '601012', amount: 800 },
	{ ticker: '300750', amount: 800 },
	{ ticker: OTHER, amount: 6000, label: 'World equity ETF (not transition)' }
];
