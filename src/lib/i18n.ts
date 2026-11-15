// Texts of the admin and the panel. German is the key; every other language gets English.
// The admin sets the language of ioBroker, the adapter the panel language from the settings.
import { EN } from './i18n-en';

/** languages with their own texts; the panel fonts only have Western European letters */
export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

let current: Language = 'de';

/**
 * Sets the language of the texts. Unknown languages get English.
 *
 * @param lang language code like "de", "en" or "fr"
 */
export function setLanguage(lang: string | undefined): void {
	current = lang?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** current language */
export function language(): Language {
	return current;
}

/**
 * Text in the current language. Placeholders %s are filled in order.
 *
 * @param text German text, the key of the translation
 * @param args values for the placeholders
 */
export function t(text: string, ...args: unknown[]): string {
	let out = current === 'de' ? text : (EN[text] ?? text);
	for (const arg of args) {
		out = out.replace('%s', String(arg));
	}
	return out;
}

/**
 * A number written with a point as it is shown: decimal comma in German, point in English.
 *
 * @param text number as from toFixed or toString
 */
export function decimal(text: string): string {
	return current === 'de' ? text.replace('.', ',') : text;
}
