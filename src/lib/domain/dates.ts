/** An ISO date (YYYY-MM-DD) moved by a number of calendar days, in UTC. */
export function shiftDays(iso: string, days: number): string {
	return new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}
