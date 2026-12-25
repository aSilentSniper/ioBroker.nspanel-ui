/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Seasonal decoration: which occasion it is, and what it puts on the screensaver.
// The boot animation is drawn by the display software; it learns the occasion from the driver, which keeps it.
import { t } from './i18n';
import type { Native } from './panelconfig';
import { clean } from './protocol';

export const SEASON_IDS = ['winter', 'silvester'] as const;
export type SeasonId = (typeof SEASON_IDS)[number];

/** number of an occasion in the display software and the driver, 0 = none */
const SEASON_NUMBERS: Record<SeasonId, number> = { winter: 1, silvester: 2 };

/** names and dates for the admin */
export const SEASONS: Record<SeasonId, { readonly label: string; readonly when: string }> = {
	winter: {
		get label(): string {
			return t('Weihnachten');
		},
		get when(): string {
			return t('1.12. bis 6.1.');
		},
	},
	silvester: {
		get label(): string {
			return t('Silvester');
		},
		get when(): string {
			return t('31.12. und 1.1., geht vor');
		},
	},
};

/** winter on the screensaver: only the lights, or now and then also a scene that fills the screen */
export const WINTER_MODES = ['lights', 'pause'] as const;
export type WinterMode = (typeof WINTER_MODES)[number];

/** how long the screensaver is shown between two pauses, and how long a pause lasts */
export const PAUSE_MINUTES = { min: 1, max: 60, standard: 5 };
export const PAUSE_SECONDS = { min: 5, max: 300, standard: 20 };

export interface SeasonConfig {
	/** off, by date, or always the chosen one */
	mode: 'off' | 'auto' | 'fixed';
	fixed: SeasonId;
	/** occasions that are left out by date */
	skipped: SeasonId[];
	/** decorate the boot animation */
	boot: boolean;
	/** decorate the screensaver */
	saver: boolean;
	/** what the screensaver shows */
	winter: WinterMode;
	/** minutes from the end of a pause to the next one */
	pauseEvery: number;
	/** seconds a pause lasts */
	pauseSeconds: number;
	/** fireworks at New Year, from midnight until somebody taps, six o'clock at the latest */
	midnight: boolean;
	/** the fireworks also come while the night mode keeps the display off */
	midnightAtNight: boolean;
}

function isSeason(value: unknown): value is SeasonId {
	return SEASON_IDS.includes(value as SeasonId);
}

function within(value: unknown, range: { min: number; max: number; standard: number }): number {
	const number = Math.round(Number(value));
	return number >= range.min && number <= range.max ? number : range.standard;
}

/**
 * Reads the settings; what is missing or unknown gets its default.
 *
 * @param native adapter settings
 */
export function seasonConfig(native: Native): SeasonConfig {
	return {
		mode: native.seasonMode === 'off' || native.seasonMode === 'fixed' ? native.seasonMode : 'auto',
		fixed: isSeason(native.seasonFixed) ? native.seasonFixed : 'winter',
		skipped: Array.isArray(native.seasonSkipped) ? native.seasonSkipped.filter(isSeason) : [],
		boot: native.seasonBoot !== false,
		saver: native.seasonSaver !== false,
		winter: WINTER_MODES.find(mode => mode === native.seasonWinter) ?? 'pause',
		pauseEvery: within(native.seasonPauseEvery, PAUSE_MINUTES),
		pauseSeconds: within(native.seasonPauseSeconds, PAUSE_SECONDS),
		midnight: native.seasonMidnight !== false,
		midnightAtNight: native.seasonMidnightAtNight === true,
	};
}

/**
 * Occasion of a day, from the settings and the date.
 *
 * @param config the settings
 * @param now the day
 */
export function seasonAt(config: SeasonConfig, now: Date): SeasonId | undefined {
	if (config.mode === 'off') {
		return undefined;
	}
	if (config.mode === 'fixed') {
		return config.fixed;
	}
	const month = now.getMonth() + 1;
	const day = now.getDate();
	// New Year lies within the Christmas season and wins
	if (((month === 12 && day === 31) || (month === 1 && day === 1)) && !config.skipped.includes('silvester')) {
		return 'silvester';
	}
	if ((month === 12 || (month === 1 && day <= 6)) && !config.skipped.includes('winter')) {
		return 'winter';
	}
	return undefined;
}

/**
 * Number of the occasion the boot animation shows, 0 = none.
 *
 * @param config the settings
 * @param now the day
 */
export function bootSeason(config: SeasonConfig, now: Date): number {
	const season = config.boot ? seasonAt(config, now) : undefined;
	return season ? SEASON_NUMBERS[season] : 0;
}

/**
 * Tells the driver the occasion. It keeps it, so the panel knows it at the next start without Wi-Fi.
 *
 * @param topic Tasmota topic
 * @param season number of the occasion
 */
export function seasonCommand(topic: string, season: number): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/NspSeason`, payload: String(season) };
}

/**
 * Text for the days that have one, undefined on all others.
 *
 * @param season the occasion
 * @param now the day
 */
function greeting(season: SeasonId, now: Date): string | undefined {
	const month = now.getMonth() + 1;
	const day = now.getDate();
	if (season === 'silvester') {
		if (month === 12 && day === 31) {
			return t('GUTEN RUTSCH');
		}
		return month === 1 && day === 1 ? t('FROHES NEUES JAHR') : undefined;
	}
	if (month !== 12 || day > 26) {
		return undefined;
	}
	return day < 24 ? t('NOCH %s MAL SCHLAFEN', 24 - day) : t('FROHE WEIHNACHTEN');
}

/** lights, snowfall and winter scene on the screensaver need this display software, it draws them on its own */
export const SNOW_TFT = '0.9.0';
/** comes right after the page switch */
const LIGHTS_MESSAGE = 'snw~1';
/** the winter scene that fills the screen until the next page comes */
export const SCENE_MESSAGE = 'snw~2';

export interface SaverDecoration {
	/** switches the lights on, empty when the display software is too old for it */
	scene: string[];
	/** stands in place of the date right now */
	line?: string;
}

/**
 * Decoration of the screensaver, undefined without one.
 *
 * @param config the settings
 * @param now current time; the text takes turns with the date every minute
 * @param snow the display software knows the winter scene
 */
export function saverDecoration(config: SeasonConfig, now: Date, snow: boolean): SaverDecoration | undefined {
	const season = config.saver ? seasonAt(config, now) : undefined;
	if (!season) {
		return undefined;
	}
	return {
		scene: snow ? [LIGHTS_MESSAGE] : [],
		line: now.getMinutes() % 2 === 1 ? greeting(season, now) : undefined,
	};
}

/**
 * Does the winter scene fill the screen now and then?
 *
 * @param config the settings
 * @param now current time
 */
export function hasPauses(config: SeasonConfig, now: Date): boolean {
	return config.saver && config.winter === 'pause' && !!seasonAt(config, now);
}

/** the fireworks need this display software, it draws them on its own */
export const FIREWORKS_TFT = '0.8.0';
/** hour of January 1st the fireworks end at the latest */
const FIREWORKS_END_HOUR = 6;

/** what the fireworks show */
export interface Fireworks {
	year: number;
	text: string;
}

/**
 * Text of the fireworks.
 *
 * @param now current time; a preview before New Year already shows the new year
 */
export function fireworksOf(now: Date): Fireworks {
	const newYear = now.getMonth() === 0 && now.getDate() === 1;
	return { year: now.getFullYear() + (newYear ? 0 : 1), text: t('FROHES NEUES JAHR') };
}

/**
 * Message that starts the fireworks; the next page ends them.
 *
 * @param fireworks year and text
 */
export function fireworksMessage(fireworks: Fireworks): string {
	return `fw~${fireworks.year}~${clean(fireworks.text)}`;
}

/**
 * Is it time for the fireworks: January 1st from midnight until six?
 *
 * @param config the settings
 * @param now current time
 * @param night is the night mode on right now?
 */
export function fireworksDue(config: SeasonConfig, now: Date, night: boolean): boolean {
	const wanted =
		config.midnight &&
		(config.mode === 'fixed' || (config.mode === 'auto' && !config.skipped.includes('silvester'))) &&
		(!night || config.midnightAtNight);
	return wanted && now.getMonth() === 0 && now.getDate() === 1 && now.getHours() < FIREWORKS_END_HOUR;
}

/**
 * Milliseconds until the fireworks begin or have to end, whichever comes next.
 *
 * @param now current time
 */
export function fireworksChangeIn(now: Date): number {
	const end = new Date(now.getFullYear(), 0, 1, FIREWORKS_END_HOUR);
	const next = now < end ? end : new Date(now.getFullYear() + 1, 0, 1);
	return next.getTime() - now.getTime();
}
