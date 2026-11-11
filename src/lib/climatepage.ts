/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Thermostat page: one or more heating circuits with target temperature and modes.
import {
	ALIGN,
	AREA,
	Canvas,
	clamp,
	FONT,
	numberOf,
	type DrawnPage,
	type Getter,
	type Theme,
	type Write,
} from './draw';
import type { ClimateConfig, ClimateZone } from './pages';
import { t } from './i18n';

const CARD_GAP = 8;
const CARD_WIDTH = 216;
const MODE_HEIGHT = 64;
/** modes that fit below the temperatures */
export const MAX_CLIMATE_MODES = 4;
/** heating circuits of one page */
export const MAX_ZONES = 8;
const DEFAULTS = { min: 5, max: 30, step: 0.5 };

function degrees(value: number | undefined): string {
	return value === undefined ? '--' : `${(Math.round(value * 10) / 10).toString().replace('.', ',')}°`;
}

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function climateIds(config: ClimateConfig | undefined): string[] {
	return (config?.zones ?? []).flatMap(zone =>
		[zone.tempId, zone.setId, zone.humId, zone.heatingId, zone.modeId].filter((id): id is string => !!id),
	);
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function climateStatus(config: ClimateConfig | undefined, get: Getter): { status: string; attention: boolean } {
	const zone = config?.zones?.[0];
	if (!zone) {
		return { status: t('kein Heizkreis'), attention: false };
	}
	return {
		status: `${degrees(numberOf(zone.tempId ? get(zone.tempId) : undefined))} / ${degrees(numberOf(zone.setId ? get(zone.setId) : undefined))}`,
		attention: false,
	};
}

function isHeating(zone: ClimateZone, get: Getter): boolean {
	const value = zone.heatingId ? get(zone.heatingId) : undefined;
	return value === true || (numberOf(value) ?? 0) > 0;
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings of the page
 * @param selected shown heating circuit
 * @param get current value of a datapoint
 */
export function buildClimatePage(
	theme: Theme,
	title: string,
	config: ClimateConfig | undefined,
	selected: number,
	get: Getter,
): DrawnPage {
	const canvas = new Canvas(theme);
	const zones = (config?.zones ?? []).slice(0, MAX_ZONES);
	const zone = zones[Math.min(selected, zones.length - 1)];
	if (!zone) {
		canvas.text(40, 160, 400, 40, t('Kein Heizkreis eingerichtet'), {
			color: theme.muted,
			bg: theme.bg,
			align: ALIGN.center,
		});
		return canvas.build(title);
	}
	const modes = (zone.modes ?? []).slice(0, MAX_CLIMATE_MODES);
	const height = AREA.bottom - AREA.top - (modes.length > 0 ? MODE_HEIGHT + CARD_GAP : 0);
	const right = AREA.left + CARD_WIDTH + CARD_GAP;
	const hum = zone.humId ? numberOf(get(zone.humId)) : undefined;
	const heating = isHeating(zone, get);

	canvas.part().box(AREA.left, AREA.top, CARD_WIDTH, height);
	canvas.text(34, 72, 180, 22, heating ? t('HEIZT') : t('IST'), {
		font: FONT.small,
		color: heating ? theme.accent : theme.muted,
	});
	canvas.text(30, 96, 196, 96, degrees(zone.tempId ? numberOf(get(zone.tempId)) : undefined), { font: FONT.num96 });
	canvas.text(34, height + 34, 180, 22, hum === undefined ? '' : t('Luftfeuchte %s %', Math.round(hum)), {
		font: FONT.small,
		color: theme.muted,
	});

	const target = zone.setId ? numberOf(get(zone.setId)) : undefined;
	canvas.part().box(right, AREA.top, CARD_WIDTH, height);
	canvas.text(right + 14, 72, 180, 22, t('SOLL'), { font: FONT.small, color: theme.muted });
	canvas.text(right + 14, 96, 188, 60, degrees(target), { font: FONT.num48, color: theme.accent });
	const buttonTop = AREA.top + height - 62;
	canvas.button(right + 12, buttonTop, 92, 50, '-', 'minus', false, FONT.num48);
	canvas.button(right + 112, buttonTop, 92, 50, '+', 'plus', false, FONT.num48);

	if (modes.length > 0) {
		const value = String((zone.modeId ? get(zone.modeId) : '') ?? '');
		const width = Math.floor((AREA.width - (modes.length - 1) * CARD_GAP) / modes.length);
		modes.forEach((mode, i) => {
			canvas.part();
			canvas.button(
				AREA.left + i * (width + CARD_GAP),
				AREA.bottom - MODE_HEIGHT,
				width,
				MODE_HEIGHT,
				mode.label,
				`mode:${i}`,
				mode.value === value,
			);
		});
	}
	if (zones.length > 1) {
		canvas.hit(330, 0, 150, 60, 'next');
	}
	return canvas.build(
		zones.length > 1 ? zone.name : title,
		zones.length > 1 ? `${zones.indexOf(zone) + 1} / ${zones.length}` : '',
	);
}

/**
 * Datapoints a tap writes.
 *
 * @param config settings of the page
 * @param selected shown heating circuit
 * @param action what was tapped
 * @param get current value of a datapoint
 */
export function climateWrites(
	config: ClimateConfig | undefined,
	selected: number,
	action: string,
	get: Getter,
): Write[] {
	const zones = config?.zones ?? [];
	const zone = zones[Math.min(selected, zones.length - 1)];
	if (!zone) {
		return [];
	}
	if (action === 'minus' || action === 'plus') {
		const current = zone.setId ? numberOf(get(zone.setId)) : undefined;
		if (!zone.setId || current === undefined) {
			return [];
		}
		const step = zone.step ?? DEFAULTS.step;
		const next = current + (action === 'plus' ? step : -step);
		return [{ id: zone.setId, value: clamp(next, zone.min ?? DEFAULTS.min, zone.max ?? DEFAULTS.max) }];
	}
	const match = /^mode:(\d+)$/.exec(action);
	const mode = match ? zone.modes?.[Number(match[1])] : undefined;
	if (!mode || !zone.modeId) {
		return [];
	}
	const asNumber = typeof get(zone.modeId) === 'number' && Number.isFinite(Number(mode.value));
	return [{ id: zone.modeId, value: asNumber ? Number(mode.value) : mode.value }];
}
