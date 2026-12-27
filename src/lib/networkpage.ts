/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Network page after the design: online bar, download, upload, devices and a QR code for the guest network.
import qrcode from 'qrcode-generator';
import type { NetworkConfig } from './pages';
import { clean, BACK_TAP_WIDTH } from './protocol';
import { ALIGN, Canvas, FONT, headerTitle, themeOf, type Theme } from './draw';
import type { StateValue } from './roompage';
import { t } from './i18n';

/** design coordinates inside the safe area x 20..460, y 64..304 */
const LEFT = 20;
const WIDTH = 440;
const GAP = 8;
const TOP = 64;
const HEIGHT = 240;
/** heights of the rows when all of them are shown, as the panel draws them itself */
const ROW_HEIGHT = { online: 44, speed: 128, devices: 52 };
const CARD_WIDTH = 168;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;
/** the light field of the big code, and what the code may fill inside it */
const QR_FIELD = 240;
const QR_AREA = 216;
/** one digit in the message: the panel finds the bits at a fixed place */
const MAX_QR_SCALE = 9;
/** a code this large still has five pixels per module */
export const MAX_QR_MODULES = 41;

const SECONDS_PER_DAY = 86400;
const SECONDS_PER_HOUR = 3600;

export interface NetworkPage {
	title: string;
	/** what has a datapoint; the rest is left out */
	shows: { online: boolean; down: boolean; up: boolean; devices: boolean };
	/** online state; undefined without a datapoint */
	online?: boolean;
	since: string;
	down: string;
	up: string;
	unit: string;
	devices: string;
	/** name of the guest network */
	ssid: string;
	/** rows of the QR code, true = dark */
	qr?: boolean[][];
}

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function networkIds(config: NetworkConfig | undefined): string[] {
	return [config?.onlineId, config?.sinceId, config?.downId, config?.upId, config?.devicesId].filter(
		(id): id is string => !!id,
	);
}

/**
 * How long the connection has been up.
 *
 * @param value seconds, or a ready text
 */
export function sinceText(value: StateValue): string {
	if (typeof value === 'string') {
		return value;
	}
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
		return '';
	}
	const days = Math.floor(value / SECONDS_PER_DAY);
	if (days > 0) {
		return t('seit %s %s', days, days === 1 ? t('Tag') : t('Tagen'));
	}
	const hours = Math.floor(value / SECONDS_PER_HOUR);
	return t('seit %s %s', hours, hours === 1 ? t('Stunde') : t('Stunden'));
}

function speedText(value: StateValue, divide: number | undefined): string {
	const number = typeof value === 'string' ? Number(value) : value;
	if (typeof number !== 'number' || !Number.isFinite(number)) {
		return '--';
	}
	return String(Math.round(number / (divide && divide > 0 ? divide : 1)));
}

function escapeWifi(text: string): string {
	return text.replace(/([\\;,":])/g, '\\$1');
}

/**
 * Rows of the QR code of a network, or nothing without a network name.
 *
 * @param ssid name of the network
 * @param password its password, empty for an open network
 */
export function wifiCode(ssid: string | undefined, password: string | undefined): boolean[][] | undefined {
	if (!ssid) {
		return undefined;
	}
	const auth = password ? `T:WPA;P:${escapeWifi(password)};` : 'T:nopass;';
	const code = qrcode(0, 'L');
	code.addData(`WIFI:S:${escapeWifi(ssid)};${auth};`);
	code.make();
	const size = code.getModuleCount();
	return Array.from({ length: size }, (_, row) =>
		Array.from({ length: size }, (__, column) => code.isDark(row, column)),
	);
}

/**
 * Content of the page.
 *
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function buildNetworkPage(
	title: string,
	config: NetworkConfig | undefined,
	get: (id: string) => StateValue,
): NetworkPage {
	const value = (id: string | undefined): StateValue => (id ? (get(id) ?? null) : null);
	const devices = value(config?.devicesId);
	return {
		title,
		shows: {
			online: !!(config?.onlineId || config?.sinceId),
			down: !!config?.downId,
			up: !!config?.upId,
			devices: !!config?.devicesId,
		},
		online: config?.onlineId ? value(config.onlineId) === true : undefined,
		since: sinceText(value(config?.sinceId)),
		down: speedText(value(config?.downId), config?.speedDivide),
		up: speedText(value(config?.upId), config?.speedDivide),
		unit: config?.speedUnit || 'Mbit/s',
		devices: devices === null ? '--' : String(devices),
		ssid: config?.ssid ?? '',
		qr: wifiCode(config?.ssid, config?.password),
	};
}

/**
 * Status of the page for the menu and for floor plan tiles; offline wants attention.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function networkStatus(
	config: NetworkConfig | undefined,
	get: (id: string) => StateValue,
): { status: string; attention: boolean } {
	if (!config?.onlineId) {
		return { status: t('Netzwerk'), attention: false };
	}
	const online = get(config.onlineId) === true;
	return { status: online ? 'online' : 'offline', attention: !online };
}

/**
 * Header of the page, it clears the screen.
 *
 * @param page content of the page
 */
export function networkHeaderMessage(page: NetworkPage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~`;
}

function pad(value: number): string {
	return String(value).padStart(3, '0');
}

/**
 * The big QR code: the light field, and one message per row with the bits at a fixed place.
 *
 * @param page content of the page
 * @param qr rows of the code
 * @param hint what a tap does
 */
function qrMessages(page: NetworkPage, qr: boolean[][], hint: string): string[] {
	const scale = Math.max(1, Math.min(MAX_QR_SCALE, Math.floor(QR_AREA / qr.length)));
	const margin = Math.floor((QR_FIELD - qr.length * scale) / 2);
	return [
		`nw~z~${clean(page.ssid)}~${t('Scannen zum Verbinden')}~${hint}`,
		...qr.map(
			(row, i) =>
				`nw~r~${pad(LEFT + margin)}~${pad(TOP + margin + i * scale)}~${scale}~${pad(row.length)}~${row.map(dark => (dark ? 1 : 0)).join('')}`,
		),
	];
}

/**
 * Whether the guest network is all there is: then the page shows its big code right away.
 *
 * @param page content of the page
 */
export function isOnlyQr(page: NetworkPage): boolean {
	return !!page.qr && !Object.values(page.shows).some(Boolean);
}

/**
 * Whether every value has a datapoint: the panel draws this layout itself, otherwise see `valueMessages`.
 *
 * @param page content of the page
 */
export function isComplete(page: NetworkPage): boolean {
	return page.online !== undefined && Object.values(page.shows).every(Boolean);
}

/**
 * The values that have a datapoint, spread over the whole height.
 *
 * @param page content of the page
 * @param theme colors of the panel
 */
export function valueMessages(page: NetworkPage, theme: Theme): string[] {
	const { shows } = page;
	const canvas = new Canvas(theme);
	const width = page.qr ? WIDTH - CARD_WIDTH - GAP : WIDTH;
	const cards = [
		...(shows.down ? [{ label: t('Download'), value: page.down, color: theme.info, down: true }] : []),
		...(shows.up ? [{ label: t('Upload'), value: page.up, color: theme.ok, down: false }] : []),
	];
	const rows = [
		...(shows.online ? (['online'] as const) : []),
		...(cards.length > 0 ? (['speed'] as const) : []),
		...(shows.devices ? (['devices'] as const) : []),
	];
	if (rows.length === 0) {
		canvas.text(LEFT, TOP, width, HEIGHT, t('Noch keine Datenpunkte'), {
			color: theme.muted,
			bg: theme.bg,
			align: ALIGN.center,
		});
	}
	const room = HEIGHT - (rows.length - 1) * GAP;
	const total = rows.reduce((sum, row) => sum + ROW_HEIGHT[row], 0);
	let y = TOP;
	rows.forEach((row, i) => {
		const last = i === rows.length - 1;
		const h = last ? TOP + HEIGHT - y : Math.round((room * ROW_HEIGHT[row]) / total);
		if (row === 'online') {
			const known = page.online !== undefined;
			const bg = !known ? theme.tile : page.online ? theme.ok : theme.warn;
			const color = known ? 0 : theme.text;
			const label = !known ? t('Online') : page.online ? t('ONLINE') : t('OFFLINE');
			canvas.box(LEFT, y, width, h, bg);
			canvas.text(LEFT + 14, y + 4, 110, h - 8, label, { font: FONT.num24, color, bg });
			canvas.text(LEFT + 128, y + 4, width - 142, h - 8, page.since, {
				font: FONT.small,
				color,
				bg,
				align: ALIGN.right,
			});
		} else if (row === 'devices') {
			canvas.box(LEFT, y, width, h);
			canvas.text(LEFT + 14, y + 4, 130, h - 8, t('Geräte online'), { font: FONT.small, color: theme.muted });
			canvas.text(LEFT + width - 114, y + 4, 100, h - 8, page.devices, {
				font: FONT.num32,
				color: theme.accent,
				align: ALIGN.right,
			});
		} else {
			const w = (width - (cards.length - 1) * GAP) / cards.length;
			const top = y + Math.floor((h - ROW_HEIGHT.speed) / 2);
			cards.forEach((card, column) => {
				const x = LEFT + column * (w + GAP);
				canvas.box(x, y, w, h);
				for (let step = 0; step < 3; step++) {
					canvas.fill(
						x + 12 + step * 2,
						top + 16 + (card.down ? step : 2 - step) * 2,
						10 - step * 4,
						2,
						card.color,
					);
				}
				canvas.text(x + 28, top + 8, w - 40, 22, card.label, { font: FONT.small, color: theme.muted });
				canvas.text(x + 12, top + 32, w - 24, 52, card.value, { font: FONT.num48, color: card.color });
				canvas.text(x + 12, top + 90, w - 24, 22, page.unit, { font: FONT.small, color: theme.muted });
			});
		}
		y += h + GAP;
	});
	return canvas.build('').groups.flat();
}

/**
 * Everything below the header.
 *
 * @param page content of the page
 * @param showQr the big QR code is shown instead
 * @param theme colors of the panel
 */
export function networkMessages(page: NetworkPage, showQr = false, theme: Theme = themeOf()): string[] {
	if (page.qr && (showQr || isOnlyQr(page))) {
		// without anything else on the page there is nothing to go back to
		return qrMessages(page, page.qr, isOnlyQr(page) ? '' : t('Tippen schließt'));
	}
	const card = page.qr ? [`nw~k~${t('GAST-WLAN')}~${clean(page.ssid)}~${t('Tippen für QR-Code')}`] : [];
	if (!isComplete(page)) {
		return [...valueMessages(page, theme), ...card];
	}
	const width = page.qr ? WIDTH - CARD_WIDTH - GAP : WIDTH;
	const state = page.online ? 1 : 0;
	const label = page.online ? t('ONLINE') : t('OFFLINE');
	return [
		`nw~s~${width}~${label}~${clean(page.since)}~${state}`,
		`nw~c~${width}~0~Download~${clean(page.down)}~${clean(page.unit)}`,
		`nw~c~${width}~1~Upload~${clean(page.up)}~${clean(page.unit)}`,
		`nw~d~${width}~${t('Geräte online')}~${clean(page.devices)}`,
		...card,
	];
}

/**
 * What a tap hits: the back arrow, or the guest network card. In front of the big code any tap closes it.
 *
 * @param page content of the page
 * @param showQr the big QR code is shown
 * @param x design x
 * @param y design y
 */
export function networkTapAt(page: NetworkPage, showQr: boolean, x: number, y: number): 'back' | 'qr' | undefined {
	if (x < BACK_WIDTH && y < HEADER_BOTTOM) {
		return 'back';
	}
	if (isOnlyQr(page)) {
		return undefined;
	}
	if (showQr) {
		return 'qr';
	}
	return page.qr && x >= LEFT + WIDTH - CARD_WIDTH && y >= TOP ? 'qr' : undefined;
}
