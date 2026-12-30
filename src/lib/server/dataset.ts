import companies from '../../../data/companies.csv?raw';
import countries from '../../../data/countries.csv?raw';
import fx from '../../../data/fx.csv?raw';
import sources from '../../../data/sources.csv?raw';
import world from '../../../data/world.csv?raw';
import capacity from '../../../data/company-capacity.csv?raw';
import companyCountries from '../../../data/company-countries.csv?raw';
import fundCountries from '../../../data/fund-countries.csv?raw';
import fundHoldings from '../../../data/fund-holdings.csv?raw';
import shares from '../../../data/company-shares.csv?raw';
import { buildDataset } from '#lib/data.ts';

export const dataset = buildDataset({ sources, countries, world, fx, companies, capacity, companyCountries, fundHoldings, fundCountries, shares });

/** Listed companies and funds by ticker, built once. */
export const companyByTicker = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));
