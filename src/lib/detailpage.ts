/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Details of a tile, opened with a long press: light, shutter, fan, a choice of values, timer and lock.
import type { RoomTileConfig } from './floorplan';
import {
	ALIGN,
	AREA,
	Canvas,
	clamp,
	FONT,
	hexToHue,
	hueToHex,
	numberOf,
	type DrawnPage,
	type Getter,
	type Theme,
	type Write,
} from './draw';
import { hexToRgb565 } from './protocol';
import { DEFAULT_FAN_STEPS, fanStep } from './roompage';
import { t } from './i18n';

/** dark text on the green and yellow status */
const INK_ON_STATUS = 4226;
const CARD = { step: 82, height: 74 };
const BAR = { inset: 14, top: 34, height: 24, pointer: 5 };
/** on/off button in the header */
const HEAD_BUTTON = { x: 376, y: 14, w: 84, h: 36 };
const WARM = [255, 180, 107];
const COLD = [207, 228, 255];
const COLOR_STEPS = 24;
const CT_STEPS = 16;
const MAX_FAN_STEPS = 5;
const FAN_TOP = 64;
const OPTION_ROWS = 4;
const OPTION = { step: 60, height: 54, width: 216, gap: 8 };
/** choices on the panel */
export const MAX_OPTIONS = OPTION_ROWS * 2;
const BUTTON_ROW = { top: 228, height: 76, gap: 8 };
/** how a slider sets a percent value: a little snapping, nobody hits 37 with a finger */
const SNAP = 5;

export type DetailKind = 'light' | 'shutter' | 'fan' | 'select' | 'timer' | 'lock';

const DETAIL_TITLES: Record<DetailKind, string> = {
	get light(): string {
		return t('LICHT');
	},
	get shutter(): string {
		return t('ROLLO');
	},
	get fan(): string {
		return t('VENTILATOR');
	},
	get select(): string {
		return t('AUSWAHL');
	},
	get timer(): string {
		return t('TIMER');
	},
	get lock(): string {
		return t('SCHLOSS');
	},
};

export interface TimerView {
	/** seconds left */
	left: number;
	running: boolean;
}

/**
 * Does the tile have a detail page, and which one?
 *
 * @param tile tile settings
 */
export function detailKind(tile: RoomTileConfig): DetailKind | undefined {
	switch (tile.type) {
		case 'light':
			return tile.dimId || tile.ctId || tile.colorId ? 'light' : undefined;
		case 'shutter':
			return tile.id ? 'shutter' : undefined;
		case 'fan':
			return tile.speedId ? 'fan' : undefined;
		case 'select':
			return tile.id ? 'select' : undefined;
		case 'timer':
			return 'timer';
		case 'lock':
			return tile.id ? 'lock' : undefined;
		default:
			return undefined;
	}
}

/**
 * Does a simple tap open the details, because the tile has nothing to switch?
 *
 * @param tile tile settings
 */
export function tapOpensDetail(tile: RoomTileConfig): boolean {
	return tile.type === 'select' || tile.type === 'timer' || tile.type === 'lock';
}

/**
 * Time on the panel.
 *
 * @param seconds seconds
 */
export function timerClock(seconds: number): string {
	const whole = Math.max(0, Math.ceil(seconds));
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function mix(ratio: number): number {
	const [r, g, b] = WARM.map((from, i) => Math.round(from + (COLD[i] - from) * ratio));
	const hex = [r, g, b].map(part => part.toString(16).padStart(2, '0')).join('');
	return hexToRgb565(`#${hex}`);
}

/** One slider in a card: its background once, the moving parts as a part of their own. */
class Sliders {
	private row = 0;

	public constructor(private readonly canvas: Canvas) {}

	private card(label: string, value: string): { x: number; y: number; w: number } {
		const { canvas } = this;
		const y = AREA.top + this.row * CARD.step;
		this.row++;
		canvas.part().box(AREA.left, y, AREA.width, CARD.height);
		canvas.text(AREA.left + 14, y + 6, 200, 24, label, { font: FONT.small, color: canvas.theme.muted });
		canvas.text(AREA.left + 226, y + 4, 200, 26, value, { font: FONT.num24, align: ALIGN.right });
		return { x: AREA.left + BAR.inset, y: y + BAR.top, w: AREA.width - 2 * BAR.inset };
	}

	public value(label: string, value: string, ratio: number, action: string, color?: number): void {
		const { x, y, w } = this.card(label, value);
		this.canvas.bar(x, y, w, BAR.height, ratio, action, color);
	}

	public colors(label: string, value: string, ratio: number, action: string, colors: number[]): void {
		const { x, y, w } = this.card(label, value);
		this.canvas.steps(x, y, w, BAR.height, colors, action);
		const { canvas } = this;
		const top = y + BAR.height + 2;
		canvas.fill(x, top, w, BAR.pointer, canvas.theme.tile);
		canvas.fill(x + Math.round((w - 12) * clamp(ratio, 0, 1)), top, 12, BAR.pointer, canvas.theme.text);
	}
}

function lightDetail(canvas: Canvas, tile: RoomTileConfig, get: Getter): void {
	const ids = tile.ids ?? [];
	const on = ids.some(id => get(id) === true);
	const sliders = new Sliders(canvas);
	if (tile.dimId) {
		const max = tile.dimMax ?? 100;
		const level = numberOf(get(tile.dimId)) ?? 0;
		const percent = Math.round((level / max) * 100);
		sliders.value(t('HELLIGKEIT'), `${percent} %`, percent / 100, 'dim');
	}
	if (tile.ctId) {
		const [low, high] = [tile.ctMin ?? 0, tile.ctMax ?? 100];
		const value = numberOf(get(tile.ctId)) ?? low;
		const label = high > 1000 ? `${Math.round(value)} K` : `${Math.round(value)}`;
		const steps = Array.from({ length: CT_STEPS }, (_, i) => mix(i / (CT_STEPS - 1)));
		sliders.colors(t('FARBTEMPERATUR'), label, (value - low) / Math.max(1, high - low), 'ct', steps);
	}
	if (tile.colorId) {
		const raw = get(tile.colorId);
		const hue = tile.colorMode === 'rgb' ? (hexToHue(String(raw ?? '')) ?? 0) : (numberOf(raw) ?? 0);
		const steps = Array.from({ length: COLOR_STEPS }, (_, i) => hexToRgb565(hueToHex((i * 360) / COLOR_STEPS)));
		sliders.colors(t('FARBE'), '', hue / 360, 'color', steps);
	}
	if (ids.length > 0) {
		canvas.part();
		canvas.button(
			HEAD_BUTTON.x,
			HEAD_BUTTON.y,
			HEAD_BUTTON.w,
			HEAD_BUTTON.h,
			on ? t('AN') : t('AUS'),
			'toggle',
			on,
		);
	}
}

function shutterDetail(canvas: Canvas, tile: RoomTileConfig, get: Getter): void {
	const sliders = new Sliders(canvas);
	const raw = tile.id ? numberOf(get(tile.id)) : undefined;
	const open = raw === undefined ? 0 : tile.invert ? 100 - raw : raw;
	sliders.value(t('POSITION'), raw === undefined ? '--' : `${Math.round(open)} %`, open / 100, 'position');
	if (tile.tiltId) {
		const tilt = numberOf(get(tile.tiltId)) ?? 0;
		sliders.value(t('LAMELLEN'), `${Math.round(tilt)} %`, tilt / 100, 'tilt');
	}
	// the German word is also the action: only what the panel shows is translated
	const labels = tile.stopId ? ['HOCH', 'STOPP', 'RUNTER'] : ['HOCH', 'RUNTER'];
	const width = (AREA.width - (labels.length - 1) * BUTTON_ROW.gap) / labels.length;
	canvas.part();
	labels.forEach((label, i) => {
		const x = AREA.left + i * (width + BUTTON_ROW.gap);
		canvas.button(
			Math.round(x),
			BUTTON_ROW.top,
			Math.round(width),
			BUTTON_ROW.height,
			t(label),
			label.toLowerCase(),
		);
	});
}

function fanDetail(canvas: Canvas, tile: RoomTileConfig, get: Getter): void {
	const on = tile.id ? get(tile.id) === true : false;
	const speed = tile.speedId ? numberOf(get(tile.speedId)) : undefined;
	const steps = Math.min(MAX_FAN_STEPS, tile.speeds ?? DEFAULT_FAN_STEPS);
	const current = on && speed !== undefined ? fanStep(tile, speed) : 0;
	const count = steps + 1;
	const gap = 8;
	const width = Math.floor((AREA.width - (count - 1) * gap) / count);
	const height = AREA.bottom - FAN_TOP;
	for (let step = 0; step < count; step++) {
		canvas.part();
		canvas.button(
			AREA.left + step * (width + gap),
			FAN_TOP,
			width,
			height,
			step === 0 ? t('AUS') : String(step),
			`speed:${step}`,
			step === current,
			step === 0 ? FONT.num24 : FONT.num48,
		);
	}
}

function selectDetail(canvas: Canvas, tile: RoomTileConfig, get: Getter): void {
	const value = String((tile.id ? get(tile.id) : '') ?? '');
	(tile.options ?? []).slice(0, MAX_OPTIONS).forEach((option, i) => {
		const column = i % 2;
		const row = Math.floor(i / 2);
		canvas.part();
		canvas.button(
			AREA.left + column * (OPTION.width + OPTION.gap),
			AREA.top + row * OPTION.step,
			OPTION.width,
			OPTION.height,
			option.label,
			`option:${i}`,
			option.value === value,
		);
	});
}

function timerDetail(canvas: Canvas, timer: TimerView): void {
	const { theme } = canvas;
	canvas.box(AREA.left, 64, AREA.width, 124);
	canvas.text(40, 80, 400, 92, timerClock(timer.left), {
		font: FONT.num96,
		color: timer.running ? theme.accent : theme.text,
		align: ALIGN.center,
	});
	canvas.part();
	['-5', '-1', '+1', '+5'].forEach((label, i) => {
		canvas.button(AREA.left + i * 112, 196, 104, 52, label, `add:${label}`, false, FONT.num32);
	});
	canvas.part();
	canvas.button(AREA.left, 256, 216, 48, timer.running ? t('PAUSE') : t('START'), 'start', !timer.running);
	canvas.button(244, 256, 216, 48, t('ZURÜCKSETZEN'), 'reset');
}

function lockDetail(canvas: Canvas, tile: RoomTileConfig, get: Getter): void {
	const { theme } = canvas;
	const locked = tile.id ? get(tile.id) === true : false;
	const color = locked ? theme.ok : theme.warn;
	canvas.box(AREA.left, 64, AREA.width, 124, color);
	canvas.text(40, 92, 400, 68, locked ? t('ABGESCHLOSSEN') : t('OFFEN'), {
		font: FONT.num48,
		color: INK_ON_STATUS,
		bg: color,
		align: ALIGN.center,
	});
	canvas.part();
	canvas.button(AREA.left, 196, 216, 108, t('ABSCHLIESSEN'), 'lock', locked);
	canvas.button(244, 196, 216, tile.openId ? 50 : 108, t('AUFSCHLIESSEN'), 'unlock', !locked);
	if (tile.openId) {
		canvas.button(244, 254, 216, 50, t('TÜR ÖFFNEN'), 'open');
	}
}

/**
 * The detail page of a tile.
 *
 * @param theme colors of the panel
 * @param tile tile settings
 * @param get current value of a datapoint
 * @param timer state of a timer tile
 */
export function buildDetail(
	theme: Theme,
	tile: RoomTileConfig,
	get: Getter,
	timer: TimerView = { left: 0, running: false },
): DrawnPage | undefined {
	const canvas = new Canvas(theme);
	const kind = detailKind(tile);
	switch (kind) {
		case 'light':
			lightDetail(canvas, tile, get);
			break;
		case 'shutter':
			shutterDetail(canvas, tile, get);
			break;
		case 'fan':
			fanDetail(canvas, tile, get);
			break;
		case 'select':
			selectDetail(canvas, tile, get);
			break;
		case 'timer':
			timerDetail(canvas, timer);
			break;
		case 'lock':
			lockDetail(canvas, tile, get);
			break;
		default:
			return undefined;
	}
	return canvas.build(tile.name ?? DETAIL_TITLES[kind]);
}

function percent(ratio: number): number {
	return Math.round((ratio * 100) / SNAP) * SNAP;
}

function shutterWrites(tile: RoomTileConfig, action: string, ratio: number): Write[] {
	const target = tile.setId || tile.id;
	const toLevel = (open: number): number => (tile.invert ? 100 - open : open);
	if (action === 'position') {
		return target ? [{ id: target, value: toLevel(percent(ratio)) }] : [];
	}
	if (action === 'tilt') {
		return tile.tiltId ? [{ id: tile.tiltId, value: percent(ratio) }] : [];
	}
	if (action === 'stopp') {
		return tile.stopId ? [{ id: tile.stopId, value: true }] : [];
	}
	return target && (action === 'hoch' || action === 'runter')
		? [{ id: target, value: toLevel(action === 'hoch' ? 100 : 0) }]
		: [];
}

function lightWrites(tile: RoomTileConfig, action: string, ratio: number, get: Getter): Write[] {
	const ids = tile.ids ?? [];
	if (action === 'toggle') {
		const on = ids.some(id => get(id) === true);
		return ids.map(id => ({ id, value: !on }));
	}
	if (action === 'dim' && tile.dimId) {
		return [{ id: tile.dimId, value: Math.round((percent(ratio) / 100) * (tile.dimMax ?? 100)) }];
	}
	if (action === 'ct' && tile.ctId) {
		const [low, high] = [tile.ctMin ?? 0, tile.ctMax ?? 100];
		return [{ id: tile.ctId, value: Math.round(low + ratio * (high - low)) }];
	}
	if (action === 'color' && tile.colorId) {
		const hue = Math.round(ratio * 360);
		return [{ id: tile.colorId, value: tile.colorMode === 'rgb' ? hueToHex(hue) : hue }];
	}
	return [];
}

function fanWrites(tile: RoomTileConfig, action: string): Write[] {
	const match = /^speed:(\d+)$/.exec(action);
	if (!match) {
		return [];
	}
	const step = Number(match[1]);
	const steps = tile.speeds ?? DEFAULT_FAN_STEPS;
	return [
		...(tile.id ? [{ id: tile.id, value: step > 0 }] : []),
		...(tile.speedId && step > 0
			? [{ id: tile.speedId, value: tile.speedPercent ? Math.round((step / steps) * 100) : step }]
			: []),
	];
}

function selectWrites(tile: RoomTileConfig, action: string, get: Getter): Write[] {
	const match = /^option:(\d+)$/.exec(action);
	const option = match ? tile.options?.[Number(match[1])] : undefined;
	if (!option || !tile.id) {
		return [];
	}
	// the datapoint keeps its type: a number stays a number
	const asNumber = typeof get(tile.id) === 'number' && Number.isFinite(Number(option.value));
	return [{ id: tile.id, value: asNumber ? Number(option.value) : option.value }];
}

function lockWrites(tile: RoomTileConfig, action: string): Write[] {
	if (action === 'open') {
		return tile.openId ? [{ id: tile.openId, value: true }] : [];
	}
	return tile.id && (action === 'lock' || action === 'unlock') ? [{ id: tile.id, value: action === 'lock' }] : [];
}

/**
 * Datapoints a tap on a detail page writes.
 *
 * @param tile tile settings
 * @param action what was tapped
 * @param ratio position on a slider
 * @param get current value of a datapoint
 */
export function detailWrites(tile: RoomTileConfig, action: string, ratio: number, get: Getter): Write[] {
	switch (detailKind(tile)) {
		case 'light':
			return lightWrites(tile, action, ratio, get);
		case 'shutter':
			return shutterWrites(tile, action, ratio);
		case 'fan':
			return fanWrites(tile, action);
		case 'select':
			return selectWrites(tile, action, get);
		case 'lock':
			return lockWrites(tile, action);
		default:
			return [];
	}
}
