import companies from '../../../data/companies.csv?raw';
import countries from '../../../data/countries.csv?raw';
import fx from '../../../data/fx.csv?raw';
import sources from '../../../data/sources.csv?raw';
import world from '../../../data/world.csv?raw';
import { buildDataset } from '#lib/data.ts';

export const dataset = buildDataset({ sources, countries, world, fx, companies });
