// DEV ONLY. Fills a local database with a few public test accounts so the ranking has something to
// show while you work on it. Never run against a real server: it refuses when NODE_ENV=production
// and only touches accounts whose email ends in @seed.invalid.
//
//   DATABASE_URL=postgres://leyden:leyden@localhost:5432/leyden npm run seed:dev
//   DATABASE_URL=... npm run seed:dev -- --remove
import { readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

if (process.env.NODE_ENV === 'production') {
	console.error('seed-dev: refusing to run with NODE_ENV=production.');
	process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
	console.error('seed-dev: set DATABASE_URL to your local development database.');
	process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
await migrate(drizzle(sql), { migrationsFolder: new URL('../drizzle', import.meta.url).pathname });
await sql`delete from users where email like '%@seed.invalid'`;

if (!process.argv.includes('--remove')) {
	const tickers = readFileSync(new URL('../data/companies.csv', import.meta.url), 'utf8')
		.trim()
		.split('\n')
		.slice(1)
		.map((line) => line.split(',')[0]);
	// Deterministic, so every developer sees the same ranking.
	let seed = 42;
	const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
	for (let i = 1; i <= 24; i++) {
		const n = String(i).padStart(2, '0');
		// Drawn without replacement: a portfolio holds each company once.
		const pool = [...tickers];
		const holdings = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => ({
			ticker: pool.splice(Math.floor(rnd() * pool.length), 1)[0],
			amount: Math.round(500 + rnd() * 20000)
		}));
		if (rnd() < 0.4) holdings.push({ ticker: 'OTHER', amount: Math.round(rnd() * 10000) });
		const portfolio = { currency: rnd() < 0.5 ? 'EUR' : 'USD', holdings, targets: { sol: 25, win: 20, sto: 20, grid: 15, own: 20 } };
		const [u] = await sql`
			insert into users (email, handle, is_public, show_mix)
			values (${`dev-seed-${n}@seed.invalid`}, ${`dev_seed_${n}`}, ${i % 6 !== 0}, ${i % 3 !== 0})
			returning id`;
		await sql`insert into portfolios (user_id, data) values (${u.id}, ${JSON.stringify(portfolio)}::jsonb)`;
	}
	console.log('seed-dev: 24 dev_seed_* accounts created (20 public). Remove them with --remove.');
} else {
	console.log('seed-dev: dev_seed_* accounts removed.');
}
await sql.end();
