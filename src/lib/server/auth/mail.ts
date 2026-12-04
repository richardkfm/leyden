// Sends sign-in links over SMTP. Without SMTP_URL, in dev or test only, the link goes to the server
// log so a developer can sign in locally.
import { MAIL_FROM, SMTP_URL } from '$app/env/private';
import nodemailer, { type Transporter } from 'nodemailer';
import { isDevOrTest } from './mode.ts';

/** Read at runtime on purpose, so a build does not freeze it. */
export function nodeEnv(): string {
	return process.env['NODE_ENV'] ?? 'development';
}

let transport: Transporter | null = null;

/** Test-only: the last link per email, read by the Playwright specs. Empty unless NODE_ENV=test. */
export const testLinks = new Map<string, string>();

export async function sendLoginLink(email: string, link: string): Promise<void> {
	if (nodeEnv() === 'test') testLinks.set(email, link);
	if (!SMTP_URL) {
		if (isDevOrTest()) {
			console.log(`[auth] SMTP_URL not set. Sign-in link (dev only): ${link}`);
		} else {
			console.error('[auth] SMTP_URL is not set: sign-in emails cannot be sent.');
		}
		return;
	}
	transport ??= nodemailer.createTransport(SMTP_URL);
	await transport.sendMail({
		from: MAIL_FROM,
		to: email,
		subject: 'Your Leyden sign-in link',
		text: [
			'Open this link to sign in to Leyden. It works once, for 15 minutes:',
			'',
			link,
			'',
			'If you did not ask for it, ignore this email; nothing happens without the link.'
		].join('\n')
	});
}
