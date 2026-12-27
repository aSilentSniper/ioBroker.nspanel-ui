/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Service page after the design, without the tiles for brightness and screensaver: update, info, relays and restart.
import { clean, BACK_TAP_WIDTH } from './protocol';
import { headerTitle } from './draw';
import { t } from './i18n';

/** design coordinates inside the safe area x 20..460, y 64..304 */
const COLUMN_STEP = 224;
const ROW_STEP = 124;
const LEFT = 20;
const TOP = 64;
const TILE_WIDTH = 216;
const TILE_HEIGHT = 116;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;
const LOCK_LEFT = 334;

const SLOT = { update: 0, info: 1, relays: 2, restart: 3 } as const;
const STYLE = { tile: 0, warn: 1 } as const;

export type ServiceAction = 'update' | 'restart' | 'relay1' | 'relay2';
export type ServiceTap = { kind: 'back' } | { kind: 'lock' } | { kind: 'action'; action: ServiceAction };

export interface ServicePage {
	title: string;
	tft: string;
	driver: string;
	/** version the adapter ships, empty without a file */
	shipped: string;
	ip: string;
	rssi: string;
	relays: boolean[];
	/** what waits for a second tap */
	confirm?: 'update' | 'restart';
}

/**
 * Header of the page: the chip locks it again. It clears the screen.
 *
 * @param page content of the page
 */
export function serviceHeaderMessage(page: ServicePage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~${t('SPERREN')}`;
}

/**
 * Everything below the header, one message per tile.
 *
 * @param page content of the page
 */
export function serviceMessages(page: ServicePage): string[] {
	const newer = page.shipped !== '' && page.shipped !== page.tft;
	const updateSub =
		page.confirm === 'update' ? t('Nochmal tippen') : newer ? t('bereit · Tippen') : t('aktuell · Tippen');
	const restartSub = page.confirm === 'restart' ? t('Nochmal tippen') : t('mit Rückfrage');
	const style = newer || page.confirm === 'update' ? STYLE.warn : STYLE.tile;
	return [
		`sv~c~${SLOT.update}~${t('TFT-UPDATE')}~v${clean(page.shipped || page.tft)}~${clean(updateSub)}~${style}`,
		`sv~i~${SLOT.info}~${t('PANEL-INFO')}~TFT ${clean(page.tft)}~${t('Treiber')} ${clean(page.driver)}~IP ${clean(page.ip)}~${t('WLAN')} ${clean(page.rssi)} dBm`,
		`sv~r~${SLOT.relays}~${t('RELAIS')}~R1~${page.relays[0] ? t('AN') : t('AUS')}~R2~${page.relays[1] ? t('AN') : t('AUS')}`,
		`sv~k~${SLOT.restart}~${t('NEU STARTEN')}~${clean(restartSub)}~${page.confirm === 'restart' ? 1 : 0}`,
	];
}

function inside(value: number, start: number, size: number): boolean {
	return value >= start && value < start + size;
}

/**
 * What a tap hits.
 *
 * @param x design x
 * @param y design y
 */
export function serviceTapAt(x: number, y: number): ServiceTap | undefined {
	if (y < HEADER_BOTTOM) {
		if (x < BACK_WIDTH) {
			return { kind: 'back' };
		}
		return x >= LOCK_LEFT ? { kind: 'lock' } : undefined;
	}
	const column = Math.floor((x - LEFT) / COLUMN_STEP);
	const row = Math.floor((y - TOP) / ROW_STEP);
	const left = LEFT + column * COLUMN_STEP;
	const top = TOP + row * ROW_STEP;
	if (
		column < 0 ||
		column > 1 ||
		row < 0 ||
		row > 1 ||
		!inside(x, left, TILE_WIDTH) ||
		!inside(y, top, TILE_HEIGHT)
	) {
		return undefined;
	}
	const slot = row * 2 + column;
	if (slot === SLOT.update) {
		return { kind: 'action', action: 'update' };
	}
	if (slot === SLOT.restart) {
		return { kind: 'action', action: 'restart' };
	}
	if (slot === SLOT.relays) {
		return { kind: 'action', action: y < top + TILE_HEIGHT / 2 + 4 ? 'relay1' : 'relay2' };
	}
	return undefined;
}

/**
 * Status of the page for the menu.
 */
export function serviceStatus(): { status: string; attention: boolean } {
	return { status: t('Einstellungen'), attention: false };
}
