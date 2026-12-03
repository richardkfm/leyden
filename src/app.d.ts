declare global {
	namespace App {
		interface Locals {
			/** The signed-in user: id and handle only. Null when signed out or accounts are off. */
			user: import('#lib/server/auth/index.ts').SessionUser | null;
		}
	}
}

export {};
