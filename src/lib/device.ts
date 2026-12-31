import { isOlder } from './protocol';
import { language, t } from './i18n';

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
	/** Tasmota version, e.g. "15.0.1" */
	tasmota?: string;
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
export const UPDATE_TASMOTA = 'Tasmota wird aktualisiert';

/** what can be updated on a panel */
export type UpdateKind = 'tft' | 'driver' | 'tasmota';

/**
 * Version number of Tasmota without the build: "16.0.0.1(6b62acc-nspanel)" or "v15.0.1" gives "16.0.0.1" or "15.0.1".
 *
 * @param raw version as Tasmota or GitHub write it
 */
export function tasmotaVersion(raw: unknown): string | undefined {
	const match = typeof raw === 'string' ? /^v?(\d+(?:\.\d+)*)/.exec(raw.trim()) : null;
	return match ? match[1] : undefined;
}

/**
 * Newest Tasmota release from the answer of the GitHub API (releases/latest).
 *
 * @param answer JSON of the API
 */
export function latestTasmota(answer: unknown): string | undefined {
	return answer && typeof answer === 'object'
		? tasmotaVersion((answer as { tag_name?: unknown }).tag_name)
		: undefined;
}

/**
 * Tasmota fetches its new version itself, from its OtaUrl (ota.tasmota.com), and restarts.
 *
 * @param topic Tasmota topic of the panel
 */
export function tasmotaUpgradeCommand(topic: string): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/Upgrade`, payload: '1' };
}

/**
 * Updates the panels could get: newer display software or driver from the adapter, newer Tasmota release.
 *
 * @param panels what each panel reports; the simulator gets no updates
 * @param shipped versions the adapter brings and the newest Tasmota
 * @param shipped.tft display software in the adapter
 * @param shipped.driver driver in the adapter
 * @param shipped.tasmota newest Tasmota release
 */
export function availableUpdates(
	panels: { id: string; name: string; tft?: string; driver?: string; tasmota?: string; online?: boolean }[],
	shipped: { tft?: string; driver?: string; tasmota?: string },
): { id: string; name: string; what: UpdateKind }[] {
	const found: { id: string; name: string; what: UpdateKind }[] = [];
	for (const panel of panels) {
		if (!panel.online || String(panel.driver ?? '').startsWith('bridge-')) {
			continue;
		}
		for (const what of ['tft', 'driver', 'tasmota'] as const) {
			const have = panel[what];
			const wanted = shipped[what];
			if (have && wanted && isOlder(have, wanted)) {
				found.push({ id: panel.id, name: panel.name, what });
			}
		}
	}
	return found;
}

/** name of what can be updated */
export function updateName(what: UpdateKind): string {
	return what === 'tft' ? t('Display-Software') : what === 'driver' ? t('Treiber') : 'Tasmota';
}

/**
 * Updates to report in ioBroker, as "panel id:kind" with the new version. What cannot be judged now (panel offline,
 * version not known yet) stays as it was, so that nothing is reported twice.
 *
 * @param before what was reported last
 * @param panels what each panel reports
 * @param shipped versions the adapter brings and the newest Tasmota
 * @param shipped.tft display software in the adapter
 * @param shipped.driver driver in the adapter
 * @param shipped.tasmota newest Tasmota release
 */
export function updatesToReport(
	before: Record<string, string>,
	panels: Parameters<typeof availableUpdates>[0],
	shipped: Parameters<typeof availableUpdates>[1],
): Record<string, string> {
	const found = new Set(availableUpdates(panels, shipped).map(update => `${update.id}:${update.what}`));
	const next: Record<string, string> = {};
	for (const panel of panels) {
		for (const what of ['tft', 'driver', 'tasmota'] as const) {
			const key = `${panel.id}:${what}`;
			const wanted = shipped[what];
			if (!panel.online || !panel[what] || !wanted) {
				if (before[key]) {
					next[key] = before[key];
				}
			} else if (found.has(key)) {
				next[key] = wanted;
			}
		}
	}
	return next;
}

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
		return { state: 'done', label: t('Update fertig'), percent: 100 };
	}
	if (flash.startsWith('Fehler')) {
		return { state: 'error', label: t('Fehler: %s', t(flash.replace(/^Fehler:?\s*/, ''))) };
	}
	const percent = /^(\d+) %$/.exec(flash);
	return percent
		? { state: 'running', label: t('Display wird aktualisiert'), percent: Number(percent[1]) }
		: { state: 'running', label: t(flash) };
}

/** number of relays and buttons of the NSPanel */
export const DEVICE_COUNT = 2;

/** what the update button of a panel offers */
export interface UpdateAction {
	label: string;
	/** version to get, only when it is newer than the panel's */
	shipped?: string;
	/** the panel has what the adapter ships */
	current?: boolean;
	/** why the button is off */
	reason?: string;
}

/**
 * The update button: an update is offered when there is one, flashing the same version again is a choice of its own.
 *
 * @param state what is known
 * @param state.have version on the panel
 * @param state.shipped version the adapter ships
 * @param state.online the panel answers
 * @param state.simulator the panel is the simulator, it takes its display from the Nextion Editor
 */
export function updateAction(state: {
	have: string | undefined;
	shipped: string | undefined;
	online: boolean;
	simulator: boolean;
}): UpdateAction {
	const { have, shipped, online, simulator } = state;
	const newer = !simulator && !!shipped && isOlder(have, shipped) ? shipped : undefined;
	const label = newer || !shipped ? t('Aktualisieren') : t('Neu aufspielen');
	if (simulator) {
		return { label: t('Aktualisieren'), reason: t('Im Simulator nicht möglich.') };
	}
	if (!shipped) {
		return { label, reason: t('Der Adapter bringt keine Datei mit.') };
	}
	if (!online) {
		return { label, shipped: newer, current: !newer, reason: t('Das Panel ist offline.') };
	}
	return { label, shipped: newer, current: !newer };
}

/**
 * Gesture a button reacts to: with immediate buttons Tasmota reports only single presses.
 *
 * @param gesture gesture from the settings
 * @param immediate the buttons act at once
 */
export function buttonGesture(gesture: string | undefined, immediate: boolean | undefined): string {
	return immediate ? 'single' : gesture || 'single';
}

/**
 * Tasmota command for immediate buttons. Without it Tasmota waits about half a second for a second press.
 *
 * @param topic Tasmota topic
 * @param immediate the buttons act at once
 */
export function immediateButtonsCommand(
	topic: string,
	immediate: boolean | undefined,
): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/SetOption13`, payload: immediate ? '1' : '0' };
}

/**
 * Status in the head of the settings.
 *
 * @param alive the adapter runs, undefined until it was read, null when reading failed
 * @param connected the adapter reaches the broker
 */
export function adapterStatus(
	alive: boolean | null | undefined,
	connected: boolean | null,
): { text: string; tone: '' | 'ok' | 'bad' } {
	if (alive === undefined) {
		return { text: t('Status wird gelesen …'), tone: '' };
	}
	if (alive === false) {
		return { text: t('Adapter läuft nicht'), tone: 'bad' };
	}
	if (connected === null) {
		return { text: t('Status unbekannt'), tone: '' };
	}
	return connected ? { text: t('Broker verbunden'), tone: 'ok' } : { text: t('Broker getrennt'), tone: 'bad' };
}

/** one step of the first setup */
export interface SetupStep {
	/** what is checked */
	text: string;
	/** done, missing, not known yet, or missing on purpose (confirmed by the user) */
	state: 'ok' | 'bad' | 'wait' | 'skip';
	/** what to do while it is missing */
	todo?: string;
	/** id of the panel, a missing panel can be confirmed as offline on purpose */
	panel?: string;
}

/**
 * Checklist of the first setup: adapter, broker, panels. Unknown values wait.
 *
 * @param alive the adapter runs, undefined until it was read, null when reading failed
 * @param connected the adapter reaches the broker, null when unknown
 * @param panels id, name and online state of each panel (undefined until it was read), and whether it is
 * confirmed to be offline on purpose
 * @param source where the broker comes from: an instance of the MQTT adapter or an URL
 */
export function setupSteps(
	alive: boolean | null | undefined,
	connected: boolean | null,
	panels: { id: string; name: string; online: boolean | undefined; confirmed?: boolean }[],
	source: 'adapter' | 'external' = 'external',
): SetupStep[] {
	const known = (value: boolean | null | undefined): SetupStep['state'] =>
		value === true ? 'ok' : value === false ? 'bad' : 'wait';
	const running = alive !== false;
	const steps: SetupStep[] = [
		{
			text: t('Adapter läuft'),
			state: known(alive),
			todo: t('Die Instanz unter „Instanzen“ starten.'),
		},
		{
			text: t('Broker verbunden'),
			state: running ? known(connected) : 'wait',
			todo:
				source === 'adapter'
					? t('Läuft die gewählte Instanz des MQTT-Adapters? Unten prüfen und speichern.')
					: t('URL, Benutzer und Passwort unten prüfen und speichern. Der Adapter verbindet sich dann neu.'),
		},
		...panels.map(panel => {
			const state = running && connected ? known(panel.online) : 'wait';
			return {
				text: t('Panel „%s“ meldet sich', panel.name),
				state: state === 'bad' && panel.confirmed ? ('skip' as const) : state,
				todo: t(
					'Unter Panels das Tasmota-Topic prüfen. Tasmota muss mit demselben Broker verbunden sein, das Full Topic muss %prefix%/%topic%/ lauten.',
				),
				panel: panel.id,
			};
		}),
	];
	return steps.map(step =>
		step.state === 'bad'
			? step
			: { text: step.text, state: step.state, ...(step.panel ? { panel: step.panel } : {}) },
	);
}

/**
 * What a panel still needs before it shows the interface: connection, driver, display software.
 *
 * @param topic Tasmota topic from the settings
 * @param panel what the panel reports, undefined while it was not read yet
 * @param shippedTft display software the adapter ships
 * @returns the steps, empty when nothing is missing or nothing is known yet
 */
export function panelSteps(
	topic: string,
	panel: { online?: unknown; driver?: unknown; tft?: unknown } | undefined,
	shippedTft: string | undefined,
): SetupStep[] {
	if (!panel || !('online' in panel) || (panel.driver && panel.tft)) {
		return [];
	}
	const online = !!topic && panel.online === true;
	const steps: SetupStep[] = [
		{
			text: t('Topic eintragen und speichern'),
			state: topic ? 'ok' : 'bad',
			todo: t('Es steht in Tasmota unter Einstellungen → MQTT, z. B. nspanel_flur.'),
		},
		{
			text: t('Panel meldet sich'),
			state: online ? 'ok' : topic ? 'bad' : 'wait',
			todo: t(
				'Tasmota muss mit demselben Broker verbunden sein und als Full Topic %prefix%/%topic%/ haben. nspanel-lovelace-ui stellt das um.',
			),
		},
		{
			text: t('Treiber aufspielen'),
			state: panel.driver ? 'ok' : online ? 'bad' : 'wait',
			todo: t(
				'In Tasmota die Datei autoexec.be anlegen, einziger Inhalt: load("nspanel-ui.be"). Einen alten Treiber darin ersetzen. Dann unten bei Treiber auf den Knopf drücken.',
			),
		},
		{
			text: t('Display-Software aufspielen'),
			state: panel.tft ? 'ok' : online && panel.driver ? 'bad' : 'wait',
			todo: shippedTft
				? t('Unten bei Display-Software auf den Knopf drücken. Das dauert etwa 5 Minuten.')
				: t('Der Adapter bringt keine Datei mit.'),
		},
	];
	return steps.map(step => (step.state === 'bad' ? step : { text: step.text, state: step.state }));
}

const DOCS = 'https://github.com/aSilentSniper/ioBroker.nspanel-ui/blob/main/docs';

/** the setup guide in the language of the admin */
export function setupGuideUrl(): string {
	return language() === 'de' ? `${DOCS}/de/Einrichtung.md` : `${DOCS}/en/Setup.md`;
}

/** the part of the guide for panels that already run something else */
export function migrationGuideUrl(): string {
	return language() === 'de' ? `${DOCS}/de/Umstieg.md` : `${DOCS}/en/Migration.md`;
}

/**
 * What overwrites a command the broker would repeat after a reconnect. An empty command only asks Tasmota for
 * the setting, except Buzzer: empty means one beep, 0 means quiet.
 *
 * @param topic command topic
 */
export function oneShotClear(topic: string): string {
	return topic.endsWith('/Buzzer') ? '0' : '';
}

/**
 * Panels confirmed to be offline on purpose, without those that came online again: their confirmation ends.
 *
 * @param confirmed ids confirmed so far
 * @param online online state by panel id
 */
export function stillConfirmed(confirmed: string[], online: Record<string, boolean>): string[] {
	return confirmed.filter(id => online[id] !== true);
}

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
		`tele/${topic}/INFO1`,
		`tele/${topic}/INFO2`,
		`tele/${topic}/SENSOR`,
		`stat/${topic}/STATUS2`,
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
		{ topic: `cmnd/${topic}/STATUS`, payload: '2' },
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

/** silence after which the adapter asks whether the panel is still there */
export const PANEL_SILENCE_MS = 60_000;
/** time the panel has to answer that question */
export const PANEL_ANSWER_MS = 15_000;
/** right after subscribing the broker repeats stored messages (publishOnSubscribe): they say nothing */
export const PANEL_SETTLE_MS = 3_000;

/**
 * Watch over the connection of a panel. The last will (LWT) alone is not enough: the broker keeps an old
 * "Online", and when the broker itself goes down, the panel's "Offline" is never sent.
 */
export interface PanelWatch {
	/** the adapter subscribed at this time */
	since: number;
	/** silence counts from here: the last sign of life or the last check */
	quietSince: number;
	/** the adapter asked at this time and waits for an answer */
	askedAt?: number;
}

/**
 * Starts watching after the adapter (re)subscribed: it asks as soon as the repeated messages are through.
 *
 * @param now current time in ms
 */
export function startWatch(now: number): PanelWatch {
	return { since: now, quietSince: now - PANEL_SILENCE_MS };
}

/**
 * Is the message a sign of life of the panel? The last will is not: it may be an old one of the broker.
 *
 * @param topic MQTT topic
 * @param panelTopic Tasmota topic of the panel
 */
export function isLifeSign(topic: string, panelTopic: string): boolean {
	return (
		(topic.startsWith(`tele/${panelTopic}/`) || topic.startsWith(`stat/${panelTopic}/`)) &&
		topic !== `tele/${panelTopic}/LWT`
	);
}

/**
 * The panel sent something. Inside the settle time it counts for nothing, the broker repeats old messages then.
 *
 * @param watch current watch
 * @param now current time in ms
 */
export function watchSeen(watch: PanelWatch, now: number): { watch: PanelWatch; alive: boolean } {
	if (now - watch.since < PANEL_SETTLE_MS) {
		return { watch, alive: false };
	}
	return { watch: { since: watch.since, quietSince: now }, alive: true };
}

/**
 * Regular check: ask after a silence, give up when the answer does not come.
 *
 * @param watch current watch
 * @param now current time in ms
 */
export function watchTick(watch: PanelWatch, now: number): { watch: PanelWatch; action: 'none' | 'ask' | 'offline' } {
	if (now - watch.since < PANEL_SETTLE_MS) {
		return { watch, action: 'none' };
	}
	if (watch.askedAt !== undefined) {
		return now - watch.askedAt >= PANEL_ANSWER_MS
			? { watch: { since: watch.since, quietSince: now }, action: 'offline' }
			: { watch, action: 'none' };
	}
	return now - watch.quietSince >= PANEL_SILENCE_MS
		? { watch: { ...watch, askedAt: now }, action: 'ask' }
		: { watch, action: 'none' };
}

/**
 * Reads what a message says about the panel itself.
 *
 * @param topic MQTT topic of the message
 * @param payload payload as text
 * @param panelTopic Tasmota topic of the panel
 */
export function parseStatusMessage(topic: string, payload: string, panelTopic: string): PanelStatus {
	if (topic === `tele/${panelTopic}/INFO1` || topic === `stat/${panelTopic}/STATUS2`) {
		try {
			const data = JSON.parse(payload) as { Info1?: { Version?: unknown }; StatusFWR?: { Version?: unknown } };
			const tasmota = tasmotaVersion(data.Info1?.Version ?? data.StatusFWR?.Version);
			return tasmota ? { tasmota } : {};
		} catch {
			return {};
		}
	}
	if (topic === `tele/${panelTopic}/LWT`) {
		// "Online" may be an old message the broker keeps; only "Offline" is sure, "Online" is checked by asking
		return payload.trim() === 'Online' ? {} : { online: false };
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
