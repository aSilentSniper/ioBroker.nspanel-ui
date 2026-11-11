/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Alarm page: state of the system, arm modes, disarming needs the PIN.
import { ALIGN, AREA, Canvas, FONT, type DrawnPage, type Getter, type Theme, type Write } from './draw';
import type { AlarmConfig, AlarmMode } from './pages';
import { t } from './i18n';

const STATUS_HEIGHT = 104;
/** dark text on the green and yellow status */
const INK_ON_STATUS = 4226;
const BUTTON = { top: 176, height: 60, step: 68, width: 216, gap: 8 };

export const ALARM_MODES: { mode: AlarmMode; label: string; text: string }[] = [
	{
		mode: 'off',
		get label(): string {
			return t('UNSCHARF');
		},
		get text(): string {
			return t('Alarmanlage aus');
		},
	},
	{
		mode: 'home',
		get label(): string {
			return t('ANWESEND');
		},
		get text(): string {
			return t('Außenhaut scharf');
		},
	},
	{
		mode: 'night',
		get label(): string {
			return t('NACHT');
		},
		get text(): string {
			return t('Nacht scharf');
		},
	},
	{
		mode: 'away',
		get label(): string {
			return t('ABWESEND');
		},
		get text(): string {
			return t('Alles scharf');
		},
	},
];

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function alarmIds(config: AlarmConfig | undefined): string[] {
	return [config?.modeId, config?.triggeredId].filter((id): id is string => !!id);
}

/**
 * Mode the alarm system is in.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function alarmMode(config: AlarmConfig | undefined, get: Getter): AlarmMode | undefined {
	const value = String((config?.modeId ? get(config.modeId) : '') ?? '');
	return ALARM_MODES.find(({ mode }) => (config?.values?.[mode] ?? mode) === value)?.mode;
}

/**
 * Has the alarm gone off?
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function alarmTriggered(config: AlarmConfig | undefined, get: Getter): boolean {
	return !!config?.triggeredId && get(config.triggeredId) === true;
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function alarmStatus(config: AlarmConfig | undefined, get: Getter): { status: string; attention: boolean } {
	const triggered = alarmTriggered(config, get);
	const mode = ALARM_MODES.find(entry => entry.mode === alarmMode(config, get));
	return { status: triggered ? 'ALARM' : (mode?.text ?? t('unbekannt')), attention: triggered };
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function buildAlarmPage(theme: Theme, title: string, config: AlarmConfig | undefined, get: Getter): DrawnPage {
	const canvas = new Canvas(theme);
	const current = alarmMode(config, get);
	const triggered = alarmTriggered(config, get);
	const entry = ALARM_MODES.find(({ mode }) => mode === current);
	const color = triggered ? theme.alarm : current === 'off' ? theme.ok : current ? theme.warn : theme.tile;
	const ink = color === theme.tile || triggered ? theme.text : INK_ON_STATUS;
	canvas.box(AREA.left, AREA.top, AREA.width, STATUS_HEIGHT, color);
	canvas.text(40, 74, 400, 56, triggered ? 'ALARM' : (entry?.label ?? t('UNBEKANNT')), {
		font: FONT.num48,
		color: ink,
		bg: color,
		align: ALIGN.center,
	});
	canvas.text(
		40,
		132,
		400,
		26,
		triggered ? t('Unscharf schalten beendet den Alarm') : (entry?.text ?? t('Kein Status')),
		{
			font: FONT.small,
			color: ink,
			bg: color,
			align: ALIGN.center,
		},
	);
	ALARM_MODES.forEach(({ mode, label }, i) => {
		canvas.part();
		canvas.button(
			AREA.left + (i % 2) * (BUTTON.width + BUTTON.gap),
			BUTTON.top + Math.floor(i / 2) * BUTTON.step,
			BUTTON.width,
			BUTTON.height,
			label,
			`mode:${mode}`,
			mode === current,
		);
	});
	return canvas.build(title);
}

/**
 * Does this mode ask for the PIN? Disarming always does, arming only if the settings say so.
 *
 * @param config settings of the page
 * @param mode mode that was tapped
 */
export function alarmNeedsPin(config: AlarmConfig | undefined, mode: AlarmMode): boolean {
	return mode === 'off' || config?.pinToArm === true;
}

/**
 * Datapoints a mode writes.
 *
 * @param config settings of the page
 * @param mode the mode
 * @param get current value of a datapoint
 */
export function alarmWrites(config: AlarmConfig | undefined, mode: AlarmMode, get: Getter): Write[] {
	if (!config?.modeId) {
		return [];
	}
	const value = config.values?.[mode] ?? mode;
	const asNumber = typeof get(config.modeId) === 'number' && Number.isFinite(Number(value));
	return [{ id: config.modeId, value: asNumber ? Number(value) : value }];
}
