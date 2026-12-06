// Sends sign-in links over SMTP. Without SMTP_URL, in dev or test only, the link goes to the server
// log so a developer can sign in locally.
import { MAIL_FROM, SMTP_URL } from '$app/env/private';
import nodemailer, { type Transporter } from 'nodemailer';
import { isDevOrTest, isTest } from './mode.ts';

let transport: Transporter | null = null;

/** Test-only: the last link per email, read by the Playwright specs. Empty unless NODE_ENV=test. */
export const testLinks = new Map<string, string>();

export async function sendLoginLink(email: string, link: string): Promise<void> {
	if (isTest()) testLinks.set(email, link);
	if (!SMTP_URL) {
		if (!isDevOrTest()) {
			console.error('[auth] SMTP_URL is not set: sign-in emails cannot be sent.');
			// Thrown, not ignored: the user would otherwise wait for an email that never comes.
			throw new Error('SMTP_URL is not set');
		}
		console.log(`[auth] SMTP_URL not set. Sign-in link (dev only): ${link}`);
		return;
	}
	transport ??= nodemailer.createTransport(SMTP_URL);
	await transport.sendMail({
		from: MAIL_FROM,
		to: email,
		subject: 'Your Leyden sign-in link',
		text: [
			'Open this link to sign in to Leyden. It works once, for 15 minutes, and only in the browser where you asked for it:',
			'',
			link,
			'',
			'If your mail app opens links in its own window, use "Open in browser" or copy the link into that browser.',
			'',
			'If you did not ask for it, ignore this email; nothing happens without the link.'
		].join('\n')
	});
}
