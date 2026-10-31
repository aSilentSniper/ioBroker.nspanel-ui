/** Something the panel hardware reports: a relay switched or a button pressed. */
export type DeviceEvent =
	{ kind: 'relay'; index: number; on: boolean } | { kind: 'button'; index: number; action: string };

/** what the panel reports about itself; only what a message says is set */
export interface PanelStatus {
	online?: boolean;
	ip?: string;
	driver?: string;
	tft?: string;
	model?: string;
	/** signal strength in dBm */
	rssi?: number;
	/** progress of an update, e.g. "45 %", "fertig" or a fault */
	flash?: string;
	/** temperature sensor of the panel in degrees, before the offset */
	temperature?: number;
}

/** texts of an update in the status datapoint, besides "45 %" and "Fehler: ..." */
export const UPDATE_DONE = 'fertig';
export const UPDATE_TFT = 'Display wird vorbereitet';
export const UPDATE_DRIVER = 'Treiber wird geladen';

/** what the admin shows about an update; percent is missing while nobody knows how far it is */
export interface UpdateProgress {
	state: 'running' | 'done' | 'error';
	label: string;
	percent?: number;
}

/**
 * Reads the status datapoint of an update.
 *
 * @param flash its value
 * @returns nothing while no update runs
 */
export function updateProgress(flash: unknown): UpdateProgress | undefined {
	if (typeof flash !== 'string' || flash === '') {
		return undefined;
	}
	if (flash === UPDATE_DONE) {
		return { state: 'done', label: 'Update fertig', percent: 100 };
	}
	if (flash.startsWith('Fehler')) {
		return { state: 'error', label: flash };
	}
	const percent = /^(\d+) %$/.exec(flash);
	return percent
		? { state: 'running', label: 'Display wird aktualisiert', percent: Number(percent[1]) }
		: { state: 'running', label: flash };
}

/** number of relays and buttons of the NSPanel */
export const DEVICE_COUNT = 2;

const BUTTON_ACTIONS: Record<string, string> = {
	SINGLE: 'single',
	DOUBLE: 'double',
	TRIPLE: 'triple',
	QUAD: 'quad',
	PENTA: 'penta',
	HOLD: 'long',
};

/**
 * Topics with relay and button messages of a Tasmota device.
 *
 * @param topic Tasmota topic of the panel
 */
export function deviceTopics(topic: string): string[] {
	return [
		`stat/${topic}/RESULT`,
		`tele/${topic}/STATE`,
		`tele/${topic}/INFO2`,
		`tele/${topic}/SENSOR`,
		`stat/${topic}/STATUS5`,
		...Array.from({ length: DEVICE_COUNT }, (_, i) => `stat/${topic}/POWER${i + 1}`),
	];
}

/**
 * Commands that make the panel report its address and versions.
 *
 * @param topic Tasmota topic of the panel
 */
export function statusRequests(topic: string): { topic: string; payload: string }[] {
	return [
		{ topic: `cmnd/${topic}/STATUS`, payload: '5' },
		{ topic: `cmnd/${topic}/NspInfo`, payload: '' },
	];
}

function record(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined;
}

function flashStatus(data: Record<string, unknown>): string | undefined {
	if (typeof data.percent === 'number') {
		return `${data.percent} %`;
	}
	if (data.done === true) {
		return UPDATE_DONE;
	}
	return text(data.error) ? `Fehler: ${text(data.error)}` : undefined;
}

/**
 * Reads what a message says about the panel itself.
 *
 * @param topic MQTT topic of the message
 * @param payload payload as text
 * @param panelTopic Tasmota topic of the panel
 */
export function parseStatusMessage(topic: string, payload: string, panelTopic: string): PanelStatus {
	if (topic === `tele/${panelTopic}/LWT`) {
		return { online: payload.trim() === 'Online' };
	}
	const known = [
		`tele/${panelTopic}/INFO2`,
		`stat/${panelTopic}/STATUS5`,
		`tele/${panelTopic}/RESULT`,
		`stat/${panelTopic}/RESULT`,
		`tele/${panelTopic}/STATE`,
		`tele/${panelTopic}/SENSOR`,
	];
	if (!known.includes(topic)) {
		return {};
	}
	let data: Record<string, unknown> | undefined;
	try {
		data = record(JSON.parse(payload));
	} catch {
		return {};
	}
	if (!data) {
		return {};
	}
	const net = record(data.Info2) ?? record(data.StatusNET) ?? data;
	const driver = record(data.NspInfo) ?? record(data.NspDrv);
	const flash = record(data.NspFlash);
	const status: PanelStatus = {};
	if (text(net.IPAddress)) {
		status.ip = text(net.IPAddress);
	}
	if (driver) {
		status.driver = text(driver.ver);
		status.tft = text(driver.tft);
		status.model = text(driver.model);
	}
	if (flash) {
		status.flash = flashStatus(flash);
	}
	const temperature = record(data.ANALOG)?.Temperature1;
	if (typeof temperature === 'number') {
		status.temperature = temperature;
	}
	const signal = record(data.Wifi)?.Signal;
	if (typeof signal === 'number') {
		status.rssi = signal;
	}
	return Object.fromEntries(Object.entries(status).filter(([, value]) => value !== undefined));
}

/**
 * Command that makes the panel beep.
 *
 * @param topic Tasmota topic of the panel
 * @param count number of beeps
 */
export function buzzerCommand(topic: string, count: number): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/Buzzer`, payload: `${count},2,2` };
}

/**
 * Command that switches a relay.
 *
 * @param topic Tasmota topic of the panel
 * @param index relay number, from 1
 * @param on target state, or "toggle"
 */
export function relayCommand(topic: string, index: number, on: boolean | 'toggle'): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/POWER${index}`, payload: on === 'toggle' ? 'TOGGLE' : on ? 'ON' : 'OFF' };
}

/**
 * Which relay a button press switches (when the button is coupled to a relay).
 *
 * @param target relay the button switches: "none", "1" or "2"
 * @param gesture press that switches it: single, double or long
 * @param action press that happened
 * @returns relay number, undefined if nothing is to be switched
 */
export function buttonRelay(
	target: string | undefined,
	gesture: string | undefined,
	action: string,
): number | undefined {
	const index = Number(target);
	if (!Number.isInteger(index) || index < 1 || index > DEVICE_COUNT) {
		return undefined;
	}
	return (gesture || 'single') === action ? index : undefined;
}

function relayOf(key: string, value: unknown): DeviceEvent | undefined {
	const match = /^POWER([1-9])$/.exec(key);
	if (!match || (value !== 'ON' && value !== 'OFF')) {
		return undefined;
	}
	const index = Number(match[1]);
	return index <= DEVICE_COUNT ? { kind: 'relay', index, on: value === 'ON' } : undefined;
}

/**
 * Reads relay and button messages of the panel.
 *
 * @param topic MQTT topic of the message
 * @param payload payload as text
 * @param panelTopic Tasmota topic of the panel
 */
export function parseDeviceMessage(topic: string, payload: string, panelTopic: string): DeviceEvent[] {
	const single = new RegExp(`^stat/${panelTopic}/(POWER[1-9])$`).exec(topic);
	if (single) {
		const event = relayOf(single[1], payload.trim().toUpperCase());
		return event ? [event] : [];
	}
	if (topic !== `stat/${panelTopic}/RESULT` && topic !== `tele/${panelTopic}/STATE`) {
		return [];
	}
	let data: unknown;
	try {
		data = JSON.parse(payload);
	} catch {
		return [];
	}
	if (!data || typeof data !== 'object') {
		return [];
	}
	const events: DeviceEvent[] = [];
	for (const [key, value] of Object.entries(data)) {
		const relay = relayOf(key, value);
		if (relay) {
			events.push(relay);
			continue;
		}
		const button = /^Button([1-9])$/.exec(key);
		const action =
			button && value && typeof value === 'object' && 'Action' in value && typeof value.Action === 'string'
				? BUTTON_ACTIONS[value.Action.toUpperCase()]
				: undefined;
		if (button && action && Number(button[1]) <= DEVICE_COUNT) {
			events.push({ kind: 'button', index: Number(button[1]), action });
		}
	}
	return events;
}
