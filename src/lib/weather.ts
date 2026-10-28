/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Weather for the screensaver. The values come from datapoints of any weather adapter.
import { clean, WEEKDAYS } from './protocol';

/** number of forecast days on the screensaver */
export const WEATHER_DAYS = 5;

export interface WeatherDayConfig {
	/** icon name or text of the day */
	iconId: string;
	/** lowest temperature of the day */
	minId: string;
	/** highest temperature of the day */
	maxId: string;
}

export interface WeatherConfig {
	tempId: string;
	iconId: string;
	textId: string;
	days: WeatherDayConfig[];
}

export interface WeatherView {
	/** symbol number, see symbolFromIcon */
	symbol: number;
	temp: string;
	text: string;
	days: { label: string; symbol: number; range: string }[];
}

export interface WeatherPreset {
	label: string;
	/** datapoints of this adapter for the given instance number */
	build: (instance: number) => WeatherConfig;
}

/** Known weather adapters. Everything else goes through the "custom" source. */
export const WEATHER_PRESETS: Record<string, WeatherPreset> = {
	'pirate-weather': {
		label: 'pirate-weather',
		build: instance => {
			const root = `pirate-weather.${instance}.weather`;
			return {
				tempId: `${root}.currently.temperature`,
				iconId: `${root}.currently.icon`,
				textId: `${root}.currently.summary`,
				days: Array.from({ length: WEATHER_DAYS }, (_, i) => {
					const day = `${root}.daily.${String(i).padStart(2, '0')}`;
					return { iconId: `${day}.icon`, minId: `${day}.temperatureMin`, maxId: `${day}.temperatureMax` };
				}),
			};
		},
	},
};

/**
 * Datapoints for the chosen weather source.
 *
 * @param source key of WEATHER_PRESETS or "custom"
 * @param instance instance number of the weather adapter
 * @param custom own datapoints, used when the source is "custom" or unknown
 */
export function resolveWeather(source: string, instance: number, custom: WeatherConfig): WeatherConfig {
	const preset = WEATHER_PRESETS[source];
	return preset ? preset.build(Number.isInteger(instance) && instance >= 0 ? instance : 0) : custom;
}

/** symbol numbers = index of the picture in the HMI */
export const SYMBOLS = ['sun', 'moon', 'partly', 'cloud', 'fog', 'rain', 'snow', 'thunder'] as const;

/**
 * Picks a symbol for the icon name of a weather adapter (pirate-weather, Dark Sky style names:
 * clear-day, partly-cloudy-night, light-rain, ...). Unknown names give "cloud".
 *
 * @param icon value of the icon datapoint
 * @returns index into SYMBOLS
 */
export function symbolFromIcon(icon: unknown): number {
	const name = typeof icon === 'string' ? icon.toLowerCase() : '';
	const has = (...parts: string[]): boolean => parts.some(part => name.includes(part));
	if (has('thunder', 'storm')) {
		return 7;
	}
	if (has('snow', 'sleet', 'hail', 'flurr')) {
		return 6;
	}
	if (has('rain', 'drizzle', 'shower')) {
		return 5;
	}
	if (has('fog', 'mist', 'haze')) {
		return 4;
	}
	if (has('partly', 'mostly-clear', 'mostly-sunny', 'mostly_clear')) {
		return has('night') ? 1 : 2;
	}
	if (has('clear', 'sunny')) {
		return has('night') ? 1 : 0;
	}
	return 3;
}

/**
 * Whole degrees, e.g. "7°"; "-" if the value is not a number.
 *
 * @param value state value
 */
export function formatTemp(value: unknown): string {
	const n = typeof value === 'string' ? Number(value) : value;
	if (typeof n !== 'number' || !Number.isFinite(n)) {
		return '-';
	}
	return `${Math.round(n) + 0}°`;
}

function degrees(value: unknown): string {
	const text = formatTemp(value);
	return text.endsWith('°') ? text.slice(0, -1) : text;
}

/**
 * All datapoints the weather needs (empty entries are left out).
 *
 * @param config weather settings
 */
export function weatherStateIds(config: WeatherConfig): string[] {
	const ids = [config.tempId, config.iconId, config.textId];
	for (const day of config.days.slice(0, WEATHER_DAYS)) {
		ids.push(day.iconId, day.minId, day.maxId);
	}
	return [...new Set(ids.filter(id => !!id))];
}

/**
 * Builds what the screensaver shows from the current datapoint values.
 *
 * @param config weather settings
 * @param get returns the current value of a datapoint
 * @param today today's date, labels the forecast days
 */
export function buildWeatherView(config: WeatherConfig, get: (id: string) => unknown, today: Date): WeatherView {
	const value = (id: string): unknown => (id ? get(id) : undefined);
	const text = value(config.textId);
	const days = config.days.slice(0, WEATHER_DAYS).map((day, index) => {
		const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
		const min = degrees(value(day.minId));
		const max = degrees(value(day.maxId));
		return {
			label: index === 0 ? 'HEUTE' : WEEKDAYS[date.getDay()].toUpperCase(),
			symbol: symbolFromIcon(value(day.iconId)),
			range: `${max}° / ${min}°`,
		};
	});
	return {
		symbol: symbolFromIcon(value(config.iconId)),
		temp: formatTemp(value(config.tempId)),
		text: typeof text === 'string' ? text : '',
		days,
	};
}

/**
 * Messages that draw the weather on the screensaver.
 *
 * @param view what to show
 */
export function weatherMessages(view: WeatherView): string[] {
	return [
		`wx~${view.symbol}~${clean(view.temp)}~${clean(view.text)}`,
		...view.days.map((day, i) => `fc~${i}~${clean(day.label)}~${day.symbol}~${clean(day.range)}`),
	];
}
