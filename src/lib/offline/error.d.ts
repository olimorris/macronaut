declare global {
	namespace App {
		interface Error {
			/** Set when the page couldn't be loaded because the server can't be reached. */
			offline?: boolean;
		}
	}
}

export {};
