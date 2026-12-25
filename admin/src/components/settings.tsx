import React, { useEffect, useRef, useState } from 'react';
import {
	DialogSelectID as SelectID,
	type AdminConnection as Connection,
	type IobTheme,
} from '@iobroker/adapter-react-v5';
import {
	floorNameProblem,
	floorNames,
	floorOf,
	floorPageOf,
	titleWithTurn,
	withFloorPage,
	MAX_FLOORS,
	parseRooms,
	titleFits,
	type RoomConfig,
} from '../../../src/lib/floorplan';
import { serializeRooms } from '../../../src/lib/editor-model';
import { resolveWeather, WEATHER_DAYS, WEATHER_PRESETS } from '../../../src/lib/weather';
import { parsePages, serializePages } from '../../../src/lib/pages';
import {
	GROUP_NAMES,
	PANEL_GROUPS,
	panelPath,
	panelsOf,
	routeChanges,
	settingsFor,
	withOwnGroup,
	type PanelEntry,
	type PanelGroup,
	unsavedSections,
} from '../../../src/lib/panelconfig';
import {
	adapterStatus,
	availableUpdates,
	setupGuideUrl,
	setupSteps,
	stillConfirmed,
	type UpdateKind,
} from '../../../src/lib/device';
import {
	contrastRatio,
	DEFAULT_THEME,
	MIN_TEXT_CONTRAST,
	normalizeAccent,
	onAccentColor,
} from '../../../src/lib/protocol';
import { isPin } from '../../../src/lib/pinpage';
import { mqttUrlProblem } from '../../../src/lib/input';
import { symbolGlyph } from '../../../src/lib/symbols';
import FloorplanEditor from './floorplan-editor';
import { LiveProvider } from './live';
import PagesEditor, { newId } from './pages-editor';
import RoomPageEditor from './roompage-editor';
import { PlanHeader } from './panel-header';
import { normalizeTiles } from '../../../src/lib/roompage';
import NoticeEditor from './notice-editor';
import SeasonEditor from './season-editor';
import PanelsEditor from './panels-editor';
import BackupEditor from './backup-editor';
import { useConfirm } from './confirm';
import IdField from './id-field';
import NumberField from './number-field';
import Switch from './switch';
import PasswordField from './password-field';
import { decimal, t } from '../../../src/lib/i18n';
import {
	brokerSource,
	describeInstance,
	instanceProblem,
	needsPassword,
	type MqttInstance,
} from '../../../src/lib/broker';

interface WeatherDay {
	iconId: string;
	minId: string;
	maxId: string;
}

interface SettingsProps {
	native: Record<string, any>;
	/** settings as stored, to mark unsaved changes */
	saved?: Record<string, any>;
	onChange: (attr: string, value: any) => void;
	onChangeMany: (entries: [string, any][]) => void;
	socket: Connection;
	themeName: string;
	themeType: string;
	theme: IobTheme;
	adapterName: string;
	instance: number;
}

const CUSTOM = 'custom';

/** names of what can be updated, in the language of the admin */
const UPDATE_NAMES: Record<UpdateKind, () => string> = {
	tft: () => t('Display-Software'),
	driver: () => t('Treiber'),
	tasmota: () => 'Tasmota',
};

const SECTIONS = [
	{
		key: 'connection',
		get label(): string {
			return t('Verbindung');
		},
		icon: 'lan',
		get sub(): string {
			return t('MQTT & Updates');
		},
	},
	{
		key: 'panels',
		get label(): string {
			return t('Panels');
		},
		icon: 'tablet',
		get sub(): string {
			return t('Status, Tasten, Startseite');
		},
	},
	{
		key: 'plan',
		get label(): string {
			return t('Grundriss');
		},
		icon: 'home-outline',
		get sub(): string {
			return t('Etagen & Kacheln');
		},
	},
	{
		key: 'pages',
		get label(): string {
			return t('Seiten');
		},
		icon: 'bookshelf',
		get sub(): string {
			return t('Menü, Müll, eigene Seiten');
		},
	},
	{
		key: 'display',
		get label(): string {
			return t('Anzeige');
		},
		icon: 'palette',
		get sub(): string {
			return t('Farbe, Schoner, Nacht');
		},
	},
	{
		key: 'weather',
		get label(): string {
			return t('Wetter');
		},
		icon: 'weather-partly-cloudy',
		get sub(): string {
			return t('Quelle & Datenpunkte');
		},
	},
	{
		key: 'backup',
		get label(): string {
			return t('Import / Export');
		},
		icon: 'package-variant',
		get sub(): string {
			return t('Sichern & Teilen');
		},
	},
] as const;

type Section = (typeof SECTIONS)[number]['key'];

/** area of the panel settings a section edits */
const SECTION_GROUP: Partial<Record<Section, PanelGroup>> = {
	plan: 'plan',
	pages: 'pages',
	display: 'display',
	weather: 'weather',
};

const ACCENTS = [
	{
		get name(): string {
			return t('Orange');
		},
		color: DEFAULT_THEME.accent,
	},
	{
		get name(): string {
			return t('Rot');
		},
		color: '#EF4444',
	},
	{
		get name(): string {
			return t('Pink');
		},
		color: '#EC4899',
	},
	{
		get name(): string {
			return t('Violett');
		},
		color: '#8B5CF6',
	},
	{
		get name(): string {
			return t('Blau');
		},
		color: '#3B82F6',
	},
	{
		get name(): string {
			return t('Türkis');
		},
		color: '#14B8A6',
	},
	{
		get name(): string {
			return t('Grün');
		},
		color: '#34C759',
	},
	{
		get name(): string {
			return t('Gelb');
		},
		color: '#FFD60A',
	},
];

/**
 * Name of a floor. Rooms hang on this name, so it only changes when the input is finished and valid:
 * an empty field on the way to a new name must not take the floor away.
 *
 * @param props floor, all floors and handler
 * @param props.floor current name
 * @param props.floors names of all floors
 * @param props.onRename takes over the new name
 */
function FloorNameField(props: {
	floor: string;
	floors: string[];
	onRename: (name: string) => void;
}): React.JSX.Element {
	const { floor, floors, onRename } = props;
	const [draft, setDraft] = useState(floor);
	useEffect(() => setDraft(floor), [floor]);
	const problem = floorNameProblem(draft, floors, floor);
	const commit = (): void => {
		if (problem) {
			setDraft(floor);
		} else if (draft.trim() !== floor) {
			onRename(draft.trim());
		}
	};
	return (
		<label className="ns-field">
			{t('Name der Etage (max. 4 Zeichen)')}
			<input
				value={draft}
				maxLength={4}
				aria-invalid={!!problem}
				onChange={e => setDraft(e.target.value)}
				onBlur={commit}
				onKeyDown={e => e.key === 'Enter' && !problem && commit()}
			/>
			{problem && (
				<small className="ns-warn">
					⚠ {problem} {t('Beim Verlassen bleibt der alte Name.')}
				</small>
			)}
		</label>
	);
}

/**
 * The adapter settings page: header with connection status, navigation on the left, content cards on the right.
 *
 * @param props native config and change handlers
 */
export default function Settings(props: SettingsProps): React.JSX.Element {
	const stored = props.native;
	const unsaved = props.saved ? unsavedSections(stored, props.saved) : [];
	const panels = panelsOf(stored);
	const [panelId, setPanelId] = useState(panels[0].id);
	const editing: PanelEntry = panels.find(panel => panel.id === panelId) ?? panels[0];
	// what the editors see: the shared settings, covered by what the panel keeps for itself
	const native = settingsFor(stored, editing);
	const onChangeMany = (entries: [string, any][]): void =>
		props.onChangeMany(routeChanges(panels, editing.id, entries));
	const onChange = (attr: string, value: any): void => onChangeMany([[attr, value]]);
	const [confirm, confirmDialog] = useConfirm();
	const setOwn = (group: PanelGroup, on: boolean): void => {
		if (on === !!editing.own[group]) {
			return;
		}
		const apply = (): void =>
			props.onChange(
				'panels',
				panels.map(panel => (panel.id === editing.id ? withOwnGroup(stored, panel, group, on) : panel)),
			);
		if (on) {
			apply();
			return;
		}
		confirm({
			title: t('Eigene Einstellungen verwerfen?'),
			text: t(
				'„%s“ von „%s“ nutzt danach wieder die gemeinsamen Einstellungen.',
				PANEL_GROUPS[group].label,
				editing.name,
			),
			ok: t('Verwerfen'),
			run: apply,
		});
	};
	const [section, setSection] = useState<Section>('plan');
	const [floorIndex, setFloorIndex] = useState(0);
	// the dev-server creates demo datapoints: then demo pages can be added
	const [demo, setDemo] = useState(false);
	// a tile opened a page: which one, when (the same page twice still jumps), and the way back
	const [pageFocus, setPageFocus] = useState<{ id: string; at: number; design?: boolean } | undefined>();
	const [fromTile, setFromTile] = useState(false);
	const [pick, setPick] = useState<{ current: string; apply: (id: string) => void } | null>(null);
	const [connected, setConnected] = useState<boolean | null>(null);
	// instances of the ioBroker MQTT adapter, undefined while they are read
	const [mqttInstances, setMqttInstances] = useState<MqttInstance[] | undefined>(undefined);
	useEffect(() => {
		props.socket
			.getAdapterInstances('mqtt')
			.then(objects =>
				setMqttInstances(
					objects.map(object => ({
						id: object._id.replace(/^system\.adapter\./, ''),
						type: object.native.type,
						port: object.native.port,
						url: object.native.url,
						user: object.native.user,
						enabled: (object.common as { enabled?: boolean }).enabled,
					})),
				),
			)
			.catch(() => setMqttInstances([]));
	}, []);
	// undefined until it was read, null when reading failed
	const [running, setRunning] = useState<boolean | null | undefined>(undefined);
	const [online, setOnline] = useState<Record<string, boolean>>({});
	// versions the panels report and what the adapter could install, for the update note in the head
	const [versions, setVersions] = useState<Record<string, { tft?: string; driver?: string; tasmota?: string }>>({});
	const [shipped, setShipped] = useState<{ tft?: string; driver?: string; tasmota?: string }>({});
	const panelIds = panels.map(panel => panel.id).join();
	// panels confirmed as offline on purpose, kept in this browser until they come online again
	const confirmKey = `${props.adapterName}.${props.instance}.offlineOk`;
	const [confirmed, setConfirmed] = useState<string[]>(() => {
		try {
			const list: unknown = JSON.parse(window.localStorage.getItem(confirmKey) ?? '[]');
			return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
		} catch {
			return [];
		}
	});
	const keepConfirmed = (next: string[]): void => {
		setConfirmed(next);
		try {
			window.localStorage.setItem(confirmKey, JSON.stringify(next));
		} catch {
			// no storage: the confirmation lasts until the admin is closed
		}
	};
	useEffect(() => {
		const next = stillConfirmed(confirmed, online);
		if (next.length !== confirmed.length) {
			keepConfirmed(next);
		}
	}, [online]);
	const brokerFrom = brokerSource(native.mqttSource);
	const mqttInstance = String(native.mqttInstance || 'mqtt.0');
	const chosenInstance = mqttInstances?.find(instance => instance.id === mqttInstance);
	const steps = setupSteps(
		running,
		connected,
		panels.map(panel => ({
			id: panel.id,
			name: panel.name || panel.id,
			online: online[panel.id],
			confirmed: confirmed.includes(panel.id),
		})),
		brokerFrom,
	);
	// a stopped adapter is no missing setup: the header says so, broker and panels are simply unknown
	const stopped = running === false;
	const setupMissing = !stopped && steps.some(step => step.state === 'bad');
	// first start or something is missing: open on "Verbindung" with the checklist, once
	const startChosen = useRef(false);
	useEffect(() => {
		if (startChosen.current || (!setupMissing && steps.some(step => step.state === 'wait'))) {
			return;
		}
		startChosen.current = true;
		if (setupMissing) {
			setSection('connection');
		}
	});

	// connection state of the adapter (MQTT broker reachable), refreshed every few seconds
	useEffect(() => {
		props.socket
			.getObject(`${props.adapterName}.${props.instance}.demo.wallbox_leistung`)
			.then(object => setDemo(!!object))
			.catch(() => setDemo(false));
	}, []);

	useEffect(() => {
		const id = `${props.adapterName}.${props.instance}.info.connection`;
		let alive = true;
		const read = (): void => {
			props.socket
				.getState(id)
				.then(state => alive && setConnected(state ? !!state.val : null))
				.catch(() => alive && setConnected(null));
			props.socket
				.getState(`system.adapter.${props.adapterName}.${props.instance}.alive`)
				.then(state => alive && setRunning(state ? state.val === true : null))
				.catch(() => alive && setRunning(null));
			for (const panel of panels) {
				const info = `${props.adapterName}.${props.instance}.${panelPath(panel.id)}.info`;
				props.socket
					.getState(`${info}.online`)
					.then(state => alive && setOnline(old => ({ ...old, [panel.id]: state?.val === true })))
					.catch(() => undefined);
				for (const key of ['tft', 'driver', 'tasmota'] as const) {
					props.socket
						.getState(`${info}.${key}`)
						.then(
							state =>
								alive &&
								setVersions(old => ({
									...old,
									[panel.id]: { ...old[panel.id], [key]: state?.val ? String(state.val) : undefined },
								})),
						)
						.catch(() => undefined);
				}
			}
		};
		read();
		const timer = setInterval(read, 5000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [props.socket, props.adapterName, props.instance, panelIds]);

	// what the adapter brings and the newest Tasmota; asked again now and then, the adapter looks once a day
	useEffect(() => {
		let alive = true;
		const ask = (): void => {
			props.socket
				.sendTo<unknown>(`${props.adapterName}.${props.instance}`, 'versions', {})
				.then(answer => alive && answer && typeof answer === 'object' && setShipped(answer))
				.catch(() => undefined);
		};
		ask();
		const timer = setInterval(ask, 10 * 60 * 1000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [props.socket, props.adapterName, props.instance, running]);
	const updates = availableUpdates(
		panels.map(panel => ({
			id: panel.id,
			name: panel.name || panel.id,
			online: online[panel.id],
			...versions[panel.id],
		})),
		shipped,
	);

	const hasPin = isPin(stored.pinCode);
	const rooms = parseRooms(native.rooms ?? '');
	const pages = parsePages(native.pages ?? '');
	const floors = floorNames(native.floors ?? ['EG', 'OG'], rooms.rooms);
	const floor = floors[Math.min(floorIndex, floors.length - 1)];
	const onFloor = (room: RoomConfig): boolean => floorOf(room, floors) === floor;
	const floorRooms = rooms.rooms.filter(onFloor);
	const editFloor = (next: RoomConfig[]): void =>
		onChange(
			'rooms',
			serializeRooms([...rooms.rooms.filter(room => !onFloor(room)), ...next.map(room => ({ ...room, floor }))]),
		);
	const floorPageId = floorPageOf(native.floorPages, floor);
	const floorPage = pages.pages.find(page => page.id === floorPageId && page.type === 'tiles' && !page.pin);
	const setFloorPage = (id: string | undefined): void =>
		onChange('floorPages', withFloorPage(native.floorPages, floors, floor, id));
	const addFloorPage = (): void => {
		// it is reached through its floor, the menu does not need it as well
		const id = newId(floor, pages.pages);
		onChangeMany([
			['pages', serializePages([...pages.pages, { id, name: floor.toUpperCase(), type: 'tiles', menu: false }])],
			['floorPages', withFloorPage(native.floorPages, floors, floor, id)],
		]);
	};
	const renameFloor = (name: string): void =>
		onChangeMany([
			[
				'floorPages',
				withFloorPage(
					native.floorPages,
					floors.map(f => (f === floor ? name : f)),
					name,
					floorPageId,
				),
			],
			['floors', floors.map(f => (f === floor ? name : f))],
			['rooms', serializeRooms(rooms.rooms.map(room => (onFloor(room) ? { ...room, floor: name } : room)))],
		]);

	const source: string = native.weatherSource ?? 'pirate-weather';
	const instance = Number(native.weatherInstance ?? 0);
	const custom = source === CUSTOM;
	const customDays: WeatherDay[] = Array.from({ length: WEATHER_DAYS }, (_, i) => ({
		iconId: '',
		minId: '',
		maxId: '',
		...(native.weatherDays?.[i] ?? {}),
	}));
	const shown = resolveWeather(source, instance, {
		tempId: native.weatherTempId ?? '',
		iconId: native.weatherIconId ?? '',
		textId: native.weatherTextId ?? '',
		feelsId: native.weatherFeelsId ?? '',
		windId: native.weatherWindId ?? '',
		windUnit: native.weatherWindUnit ?? 'ms',
		days: customDays,
	});
	const setDay = (index: number, field: keyof WeatherDay, value: string): void =>
		onChange(
			'weatherDays',
			customDays.map((d, j) => (j === index ? { ...d, [field]: value } : d)),
		);

	const text = (attr: string, label: string, help?: string, type?: string, warning?: string): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<input
				type={type}
				autoComplete="off"
				value={native[attr] ?? ''}
				onChange={e => onChange(attr, e.target.value)}
			/>
			{help && <small>{help}</small>}
			{warning && <small className="ns-warn">⚠ {warning}</small>}
		</label>
	);

	// whole number in a range; an emptied field goes back to the last value
	const whole = (attr: string, label: string, min: number, max?: number, help?: string): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<NumberField
				value={native[attr] === undefined || native[attr] === '' ? undefined : Number(native[attr])}
				min={min}
				max={max}
				integer
				onCommit={value => value !== undefined && onChange(attr, value)}
			/>
			{help && <small>{help}</small>}
		</label>
	);

	// text field with a button for the datapoint dialog; read-only for presets
	const idField = (label: string, value: string, set: (id: string) => void): React.JSX.Element => (
		<IdField
			label={label}
			value={value}
			disabled={!custom}
			onChange={set}
			onPick={(current, apply) => setPick({ current, apply })}
		/>
	);

	const connection = (
		<div className="ns-card">
			<h2>{t('Verbindung')}</h2>
			<p className="ns-hint">
				{t('Der MQTT-Broker, über den Adapter und Panels (Tasmota) miteinander sprechen.')}
			</p>
			{stopped && (
				<div className="ns-setup">
					<h3 className="ns-title">{t('Adapter läuft nicht')}</h3>
					<p className="ns-hint">
						{t('Die Instanz unter „Instanzen“ starten. Bis dahin sind Broker und Panels unbekannt.')}
					</p>
				</div>
			)}
			{setupMissing && (
				<div className="ns-setup">
					<h3 className="ns-title">{t('Einrichtung: Das fehlt noch')}</h3>
					<ol>
						{steps.map(step => (
							<li
								key={step.text}
								className={step.state}
							>
								<span aria-hidden="true">
									{step.state === 'ok'
										? '✓'
										: step.state === 'bad'
											? '✕'
											: step.state === 'skip'
												? '–'
												: '…'}
								</span>
								<span>
									{step.text}
									<span className="ns-sr">
										{step.state === 'ok'
											? t(': erledigt')
											: step.state === 'bad'
												? t(': fehlt')
												: step.state === 'skip'
													? t(': gewollt offline')
													: t(': offen')}
									</span>
									{step.todo && <small>{step.todo}</small>}
									{step.state === 'skip' && <small>{t('Als gewollt offline bestätigt.')}</small>}
									{step.state === 'bad' && step.panel && (
										<button
											type="button"
											className="ns-btn"
											onClick={() => keepConfirmed([...confirmed, step.panel!])}
										>
											{t('Ist gewollt offline')}
										</button>
									)}
								</span>
							</li>
						))}
					</ol>
					<p className="ns-hint">
						{t('Steht das Panel, bietet „Panels“ ein Update der Display-Software an, falls nötig.')}{' '}
						<button
							type="button"
							className="ns-btn"
							onClick={() => setSection('panels')}
						>
							{t('Zu den Panels →')}
						</button>
					</p>
					<p className="ns-hint">
						{t(
							'Neu dabei? Die Anleitung erklärt Schritt für Schritt Tasmota, Broker, Treiber und Display-Software:',
						)}{' '}
						<a
							href={setupGuideUrl()}
							target="_blank"
							rel="noreferrer"
						>
							{t('Einrichtung ↗')}
						</a>
					</p>
				</div>
			)}
			<h3>{t('Broker')}</h3>
			<div
				className="ns-choices"
				role="radiogroup"
				aria-label={t('Broker')}
			>
				{(
					[
						[
							'adapter',
							t('ioBroker-MQTT-Adapter'),
							t('Empfohlen. Die Zugangsdaten kommen aus der Instanz.'),
						],
						['external', t('Externer Broker'), t('Mosquitto o. Ä., mit URL, Benutzer und Passwort.')],
					] as const
				).map(([value, label, help]) => (
					<button
						key={value}
						type="button"
						role="radio"
						aria-checked={brokerFrom === value}
						className={`ns-choice${brokerFrom === value ? ' on' : ''}`}
						onClick={() => onChange('mqttSource', value)}
					>
						<span
							className="ns-choice-dot"
							aria-hidden="true"
						/>
						<b>{label}</b>
						<small>{help}</small>
					</button>
				))}
			</div>
			{brokerFrom === 'adapter' ? (
				<div className="ns-fields">
					<label className="ns-field">
						{t('Instanz des MQTT-Adapters')}
						{mqttInstances && mqttInstances.length > 0 ? (
							<select
								value={mqttInstance}
								onChange={e => onChange('mqttInstance', e.target.value)}
							>
								{!chosenInstance && <option value={mqttInstance}>{mqttInstance}</option>}
								{mqttInstances.map(instance => (
									<option
										key={instance.id}
										value={instance.id}
									>
										{describeInstance(instance)}
									</option>
								))}
							</select>
						) : (
							<select disabled>
								<option>{mqttInstances ? t('keine installiert') : t('wird gelesen …')}</option>
							</select>
						)}
						{mqttInstances?.length === 0 ? (
							<small className="ns-warn">
								⚠{' '}
								{t(
									'Kein MQTT-Adapter installiert. Unter „Adapter“ den Adapter „MQTT Broker/Client“ installieren und als Server/Broker einstellen, oder einen externen Broker nutzen.',
								)}
							</small>
						) : mqttInstances && instanceProblem(chosenInstance) ? (
							<small className="ns-warn">⚠ {instanceProblem(chosenInstance)}</small>
						) : (
							<small>
								{chosenInstance?.type === 'client'
									? t('Der Adapter nutzt denselben Broker wie diese Instanz. Tasmota dort anmelden.')
									: t(
											'In Tasmota die Adresse des ioBroker-Servers und Port %s eintragen.',
											Number(chosenInstance?.port) || 1883,
										)}
							</small>
						)}
					</label>
					{needsPassword(chosenInstance) && (
						<PasswordField
							label={t('Passwort für Benutzer „%s“', chosenInstance?.user ?? '')}
							value={native.mqttPassword ?? ''}
							onChange={value => onChange('mqttPassword', value)}
						>
							<small>
								{t(
									'Dasselbe wie im MQTT-Adapter. ioBroker gibt das Passwort eines anderen Adapters nicht heraus, deshalb steht es hier noch einmal.',
								)}
							</small>
						</PasswordField>
					)}
				</div>
			) : (
				<div className="ns-fields">
					{text(
						'mqttUrl',
						t('MQTT-Broker (URL)'),
						t('z. B. mqtt://192.168.1.10:1883'),
						undefined,
						mqttUrlProblem(String(native.mqttUrl ?? '')),
					)}
					{text('mqttUser', t('Benutzer'))}
					<PasswordField
						label={t('Passwort')}
						value={native.mqttPassword ?? ''}
						onChange={value => onChange('mqttPassword', value)}
					/>
				</div>
			)}
			<h3>{t('Updates')}</h3>
			<p className="ns-hint">{t('Die Panels holen Updates per HTTP direkt vom Adapter.')}</p>
			<div className="ns-fields">
				{text('updateHost', t('Adresse des ioBroker-Servers'), t('leer = automatisch'))}
				{whole('updatePort', t('Port'), 1, 65535, t('Muss in der Firewall offen sein, Standard 8099'))}
			</div>
		</div>
	);

	const floorBar = (
		<>
			{floors.map((name, i) => (
				<button
					key={i}
					type="button"
					className={`ns-btn${name === floor ? ' on' : ''}`}
					onClick={() => setFloorIndex(i)}
				>
					{name}
				</button>
			))}
			<button
				type="button"
				className="ns-btn"
				disabled={floors.length >= MAX_FLOORS}
				onClick={() => {
					onChange('floors', [...floors, t('Etage %s', floors.length + 1)]);
					setFloorIndex(floors.length);
				}}
			>
				{t('＋ Etage')}
			</button>
		</>
	);

	const floorSettings = (
		<>
			<h3>
				{t('Etage „')}
				{floor}“
			</h3>
			<FloorNameField
				floor={floor}
				floors={floors}
				onRename={renameFloor}
			/>
			<label className="ns-field">
				{t('Titel der Seite (links oben)')}
				<input
					value={native.planTitle ?? ''}
					onChange={e => onChange('planTitle', e.target.value)}
				/>
				{!titleFits(native.planTitle ?? '', floors.length) && (
					<small className="ns-warn">{t('⚠ Zu lang, wird auf dem Panel abgeschnitten.')}</small>
				)}
			</label>
			<button
				type="button"
				className="ns-btn danger"
				disabled={floors.length <= 1 || floorRooms.length > 0}
				onClick={() => {
					const left = floors.filter(f => f !== floor);
					onChangeMany([
						['floors', left],
						['floorPages', withFloorPage(native.floorPages, left, floor, undefined)],
					]);
					setFloorIndex(0);
				}}
			>
				{t('Etage löschen')}
			</button>
			{(floors.length <= 1 || floorRooms.length > 0) && (
				<p className="ns-hint">
					{floors.length <= 1
						? t('Die letzte Etage lässt sich nicht löschen.')
						: t('Löschen geht erst, wenn die Etage keine Kacheln mehr hat.')}
				</p>
			)}
		</>
	);

	const floorChoice = (
		<label
			className="ns-field"
			style={{ maxWidth: 340, marginBottom: 14 }}
		>
			{t('Etage „%s“ zeigt', floor)}
			<select
				value={floorPage?.id ?? ''}
				onChange={e => (e.target.value === '+' ? addFloorPage() : setFloorPage(e.target.value || undefined))}
			>
				<option value="">{t('Grundriss')}</option>
				{pages.pages
					.filter(page => page.type === 'tiles')
					.map(page => (
						<option
							key={page.id}
							value={page.id}
							disabled={page.pin}
						>
							{page.pin
								? t('Kachelseite „%s“ (mit PIN, nicht möglich)', page.name)
								: t('Kachelseite „%s“', page.name)}
						</option>
					))}
				<option value="+">{t('＋ Kachelseite')}</option>
			</select>
		</label>
	);

	const plan = (
		<div className="ns-card">
			<h2>{t('Grundriss')}</h2>
			<p className="ns-hint">
				{t(
					'So sieht die Seite auf dem Panel aus (440 × 240 px). Kacheln zeichnen, anklicken und unten ihre Datenpunkte festlegen.',
				)}
			</p>
			{rooms.error && (
				<div className="ns-error">
					{t('Der gespeicherte Grundriss ist ungültig (')}
					{rooms.error}
					{t('). Gezeigt wird der Standard-Grundriss; sobald du etwas änderst, wird er überschrieben.')}
				</div>
			)}
			{floorPage && floorChoice}
			{floorPage ? (
				<RoomPageEditor
					key={`${floorIndex}:${floorPage.id}`}
					heading=""
					title=""
					chipText=""
					toolbar={floorBar}
					head={turn => (
						<PlanHeader
							title={
								turn
									? titleWithTurn(native.planTitle || 'HAUS', floors.length, turn)
									: native.planTitle || 'HAUS'
							}
							floors={floors}
							active={floors.indexOf(floor)}
						/>
					)}
					tiles={normalizeTiles(floorPage.tiles ?? [])}
					linkPages={pages.pages}
					ownPageId={floorPage.id}
					onOpenPage={id => {
						setPageFocus({ id, at: Date.now(), design: true });
						setFromTile(true);
						setSection('pages');
					}}
					hasPin={hasPin}
					onTiles={tiles =>
						onChange(
							'pages',
							serializePages(
								pages.pages.map(page => (page.id === floorPage.id ? { ...page, tiles } : page)),
							),
						)
					}
					onPick={(current, apply) => setPick({ current, apply })}
					extra={() => (
						<>
							{floorSettings}
							<p className="ns-hint">
								{t(
									'Änderungen hier gelten für die Kachelseite „%s“, auch wenn sie woanders geöffnet wird.',
									floorPage.name,
								)}
								{floorRooms.length > 0 &&
									` ${t('Der Grundriss dieser Etage bleibt gespeichert (%s Kacheln).', floorRooms.length)}`}
							</p>
						</>
					)}
				/>
			) : (
				<FloorplanEditor
					key={floorIndex}
					accent={normalizeAccent(native.accent)}
					rooms={floorRooms}
					pages={pages.pages}
					hasPin={hasPin}
					onOpenPage={(id, design) => {
						setPageFocus({ id, at: Date.now(), design });
						setFromTile(true);
						setSection('pages');
					}}
					onChange={editFloor}
					onPick={(current, apply) => setPick({ current, apply })}
					above={floorChoice}
					toolbarStart={floorBar}
					idlePanel={floorSettings}
				/>
			)}
		</div>
	);

	const pagesSection = (
		<PagesEditor
			pages={pages.pages}
			rooms={rooms.rooms}
			focusId={pageFocus?.id}
			focusAt={pageFocus?.at}
			focusDesign={pageFocus?.design}
			onBackToTile={
				fromTile
					? () => {
							setFromTile(false);
							setSection('plan');
						}
					: undefined
			}
			demo={demo}
			accent={normalizeAccent(native.accent)}
			socket={props.socket}
			hasPin={hasPin}
			secrets={stored.wifiPasswords ?? ''}
			onSecrets={(next, secrets) =>
				onChangeMany([
					['pages', serializePages(next)],
					['wifiPasswords', secrets],
				])
			}
			onChange={next => onChange('pages', serializePages(next))}
			onPick={(current, apply) => setPick({ current, apply })}
		/>
	);

	const accent = normalizeAccent(native.accent);
	const accentContrast = contrastRatio(accent, DEFAULT_THEME.tile);
	const homeAfter = Number(native.homeAfter ?? editing.homeAfter ?? 0);
	const saverAfter = Number(native.saverTimeout ?? 0);
	const nightDim = Number(native.nightDim ?? 0);
	const homeNever = homeAfter > 0 && saverAfter > 0 && homeAfter >= saverAfter;

	const display = (
		<>
			<div className="ns-card">
				<h2>{t('Akzentfarbe')}</h2>
				<p className="ns-hint">
					{t(
						'Aktive Kacheln und Markierungen. Text und Symbole darauf wechseln automatisch zwischen hell und dunkel. Die Boot-Animation bleibt orange, bis der Adapter sich zum ersten Mal meldet.',
					)}
				</p>
				<div className="ns-accents">
					{ACCENTS.map(entry => (
						<button
							key={entry.color}
							type="button"
							title={entry.name}
							aria-label={entry.name}
							className={`ns-accent${entry.color === accent ? ' on' : ''}`}
							style={{ background: entry.color }}
							onClick={() => onChange('accent', entry.color)}
						/>
					))}
					<label className="ns-accent-own">
						{t('Eigene Farbe')}
						<input
							type="color"
							value={accent}
							onChange={e => onChange('accent', e.target.value.toUpperCase())}
						/>
					</label>
					<span
						className="ns-accent-sample"
						style={{ background: accent, color: onAccentColor(accent) }}
					>
						{t('Licht an')}
					</span>
				</div>
				{accentContrast < MIN_TEXT_CONTRAST && (
					<p className="ns-warn">
						{t('⚠ Als Schrift auf den Kacheln schwer lesbar (')}
						{decimal(accentContrast.toFixed(1))}
						{t(
							':1, empfohlen ab 3:1). Das betrifft Hinweise wie „Fällt aus“ oder Verspätungen. Eine hellere Farbe ist am Panel besser zu lesen.',
						)}
					</p>
				)}
			</div>
			<div className="ns-card">
				<h2>{t('Sprache am Panel')}</h2>
				<p className="ns-hint">
					{t('Texte wie Wochentage, „Fällt aus“ oder „Keine PIN gesetzt“. Gilt für alle Panels.')}
				</p>
				<div className="ns-fields">
					<label className="ns-field">
						{t('Sprache')}
						<select
							value={stored.panelLanguage ?? ''}
							onChange={e => props.onChange('panelLanguage', e.target.value)}
						>
							<option value="">{t('Wie ioBroker')}</option>
							<option value="de">Deutsch</option>
							<option value="en">English</option>
						</select>
						<small>{t('Wird nach dem Speichern mit dem Neustart des Adapters wirksam.')}</small>
					</label>
				</div>
			</div>
			<div className="ns-card">
				<h2>{t('Wenn niemand das Panel benutzt')}</h2>
				<p className="ns-hint">
					{t(
						'Beide Zeiten zählen ab der letzten Berührung. Der Rücksprung holt das Panel von einer Unterseite auf die Startseite, das Display bleibt an. Der Schoner zeigt Uhr und Wetter, danach geht es zur Startseite.',
					)}
				</p>
				<div className="ns-fields">
					{whole('saverTimeout', t('Bildschirmschoner nach (Sekunden)'), 0, undefined, t('0 = nie'))}
					<label className="ns-field">
						{t('Zurück zur Startseite nach (Sekunden)')}
						<NumberField
							value={homeAfter}
							min={0}
							integer
							onCommit={value => value !== undefined && onChange('homeAfter', value)}
						/>
						<small>{t('0 = nie')}</small>
						{homeNever && (
							<small className="ns-warn">
								{t('⚠ Wirkt nicht: Der Schoner kommt vorher, danach geht es ohnehin zur Startseite.')}
							</small>
						)}
					</label>
					{whole('dimActive', t('Helligkeit in Benutzung (%)'), 1, 100)}
					{whole('dimSaver', t('Helligkeit im Schoner (%)'), 0, 100, t('0 = Display aus'))}
				</div>
			</div>
			<NoticeEditor
				rules={Array.isArray(native.noticeRules) ? native.noticeRules : []}
				onChange={rules => onChange('noticeRules', rules)}
				onPick={(current, apply) => setPick({ current, apply })}
			/>
			<div className="ns-card">
				<h2>{t('Nachtabschaltung')}</h2>
				<p className="ns-hint">
					{t(
						'Zwischen den beiden Uhrzeiten ist die Anzeige aus oder ganz schwach an. Ein Antippen weckt das Panel kurz auf, die Tasten und Relais laufen weiter.',
					)}
				</p>
				<Switch
					label={t('Nachtabschaltung benutzen')}
					on={native.nightOff === true}
					onChange={on => onChange('nightOff', on)}
				/>
				<Switch
					label={t('Ganz leicht an lassen')}
					help={t('Statt ganz auszugehen, zeigt das Display nachts schwach den Schoner.')}
					on={nightDim > 0}
					onChange={on => onChange('nightDim', on ? 1 : 0)}
				/>
				<Switch
					label={t('Erster Tipp macht nur hell')}
					help={t(
						'Nachts macht der erste Tipp nur den Schoner hell, erst der zweite öffnet die Startseite. Bei „Antippen weckt für“ 0 bleibt das Panel dunkel.',
					)}
					on={native.nightLightFirst === true}
					onChange={on => onChange('nightLightFirst', on)}
				/>
				<div className="ns-fields">
					{text('nightFrom', t('Aus ab (Uhrzeit)'), t('z. B. 23:00'), 'time')}
					{text('nightTo', t('An ab (Uhrzeit)'), t('z. B. 06:00'), 'time')}
					{nightDim > 0 &&
						whole('nightDim', t('Helligkeit nachts (%)'), 1, 100, t('1 = so schwach wie möglich'))}
					{whole('nightWake', t('Antippen weckt für (Sekunden)'), 0, undefined, t('0 = bleibt dunkel'))}
				</div>
			</div>
			<SeasonEditor
				native={stored}
				panel={editing}
				online={online[editing.id] === true}
				unsaved={unsaved.length > 0}
				socket={props.socket}
				adapterName={props.adapterName}
				instance={props.instance}
				onChange={props.onChange}
			/>
			<div className="ns-card">
				<h2>PIN</h2>
				<p className="ns-hint">
					{t(
						'Schützt die Service-Seite, Seiten mit „PIN verlangen“, das Schloss und den Alarm. Sie gilt für alle Panels und wird verschlüsselt gespeichert.',
					)}
				</p>
				<div className="ns-fields">
					<label className="ns-field">
						{t('PIN (4 Ziffern)')}
						<input
							type="password"
							inputMode="numeric"
							autoComplete="new-password"
							maxLength={4}
							value={stored.pinCode ?? ''}
							onChange={e => props.onChange('pinCode', e.target.value.replace(/\D/g, ''))}
						/>
						{!hasPin && (
							<small className="ns-warn">
								{t('⚠ Ohne PIN bleibt alles Geschützte am Panel gesperrt.')}
							</small>
						)}
					</label>
				</div>
			</div>
		</>
	);

	const weather = (
		<div className="ns-card">
			<h2>{t('Wetter')}</h2>
			<p className="ns-hint">
				{custom
					? t('Datenpunkte selbst wählen. Das Symbol sollte ein Name wie clear-day, rain oder cloudy sein.')
					: t(
							'Die Datenpunkte ergeben sich aus der Quelle. Für einen anderen Wetter-Adapter „Eigene Datenpunkte“ wählen.',
						)}
			</p>
			<div className="ns-fields">
				<label className="ns-field">
					{t('Quelle')}
					<select
						value={source}
						onChange={e => onChange('weatherSource', e.target.value)}
					>
						{Object.entries(WEATHER_PRESETS).map(([key, preset]) => (
							<option
								key={key}
								value={key}
							>
								{preset.label}
							</option>
						))}
						<option value={CUSTOM}>{t('Eigene Datenpunkte')}</option>
					</select>
				</label>
				{!custom && (
					<label className="ns-field">
						{t('Instanz')}
						<NumberField
							value={instance}
							min={0}
							integer
							onCommit={value => value !== undefined && onChange('weatherInstance', value)}
						/>
					</label>
				)}
			</div>
			{custom && (
				<>
					<h3>{t('Jetzt')}</h3>
					<div className="ns-fields">
						{idField(t('Temperatur'), shown.tempId, id => onChange('weatherTempId', id))}
						{idField(t('Symbol'), shown.iconId, id => onChange('weatherIconId', id))}
					</div>
					<details className="ns-more">
						<summary>{t('Optional: Text, gefühlte Temperatur, Wind')}</summary>
						<div className="ns-fields">
							{idField(t('Text'), shown.textId, id => onChange('weatherTextId', id))}
							{idField(t('Gefühlte Temperatur'), shown.feelsId, id => onChange('weatherFeelsId', id))}
							{idField(t('Windgeschwindigkeit'), shown.windId, id => onChange('weatherWindId', id))}
							<label className="ns-field">
								{t('Einheit des Winddatenpunkts')}
								<select
									value={shown.windUnit}
									onChange={e => onChange('weatherWindUnit', e.target.value)}
								>
									<option value="ms">m/s</option>
									<option value="kmh">km/h</option>
									<option value="mph">mph</option>
								</select>
							</label>
						</div>
					</details>
					<h3>{t('Vorhersage (Tag 1 = heute)')}</h3>
					{(custom ? customDays : shown.days).map((day, i) => (
						<div
							key={i}
							className="ns-day"
						>
							<strong style={{ paddingBottom: 8 }}>
								{t('Tag')} {i + 1}
							</strong>
							{idField(t('Symbol'), day.iconId, id => setDay(i, 'iconId', id))}
							{idField(t('Minimum'), day.minId, id => setDay(i, 'minId', id))}
							{idField(t('Maximum'), day.maxId, id => setDay(i, 'maxId', id))}
						</div>
					))}
				</>
			)}
		</div>
	);

	const backup = (
		<BackupEditor
			native={stored}
			roomsError={rooms.error}
			onImport={props.onChangeMany}
		/>
	);

	const panelsSection = (
		<PanelsEditor
			panels={panels}
			selected={editing}
			onSelect={setPanelId}
			onChange={next => props.onChange('panels', next)}
			pages={pages.pages}
			onPick={(current, apply) => setPick({ current, apply })}
			socket={props.socket}
			adapterName={props.adapterName}
			instance={props.instance}
			stopped={running === false}
		/>
	);

	const content: Record<Section, React.JSX.Element> = {
		connection,
		panels: panelsSection,
		plan,
		pages: pagesSection,
		display,
		weather,
		backup,
	};

	const ownAreas = (panel: PanelEntry): string[] =>
		GROUP_NAMES.filter(name => panel.own[name]).map(name => PANEL_GROUPS[name].label);
	// the marks in the navigation only say something with several panels
	const navGroup = (key: Section): PanelGroup | undefined => (panels.length > 1 ? SECTION_GROUP[key] : undefined);
	const group = SECTION_GROUP[section];
	const sharedWith = panels.filter(panel => group && !panel.own[group]).map(panel => panel.name || panel.id);
	// with several panels every area says for whom the changes count, and switches right there
	const scope = group && panels.length > 1 && (
		<div className={`ns-scope${editing.own[group] ? ' own' : ''}`}>
			<div
				className="ns-segments"
				role="group"
				aria-label={t('%s: Geltung', PANEL_GROUPS[group].label)}
			>
				<button
					type="button"
					aria-pressed={!editing.own[group]}
					className={editing.own[group] ? '' : 'on'}
					onClick={() => setOwn(group, false)}
				>
					{t('Gemeinsam')}
				</button>
				<button
					type="button"
					aria-pressed={!!editing.own[group]}
					className={editing.own[group] ? 'on' : ''}
					onClick={() => setOwn(group, true)}
				>
					{t('Nur für „')}
					{editing.name || editing.id}“
				</button>
			</div>
			<p>
				{editing.own[group]
					? t('Änderungen an „%s“ gelten nur für dieses Panel.', PANEL_GROUPS[group].label)
					: sharedWith.length === panels.length
						? t('Änderungen an „%s“ gelten für alle Panels.', PANEL_GROUPS[group].label)
						: t('Änderungen an „%s“ gelten für: %s.', PANEL_GROUPS[group].label, sharedWith.join(', '))}
			</p>
		</div>
	);

	const status = adapterStatus(running, connected);

	return (
		<LiveProvider value={props.socket}>
			<div
				className={`ns${props.themeType === 'dark' ? ' dark' : ''}`}
				style={
					{
						'--panel-accent': accent,
						'--panel-on-accent': onAccentColor(accent),
					} as React.CSSProperties
				}
			>
				<header className="ns-head">
					<h1>{t('NSPanel UI')}</h1>
					<small>
						{props.adapterName}.{props.instance} ·{' '}
						{panels.length === 1 ? editing.topic || '—' : t('%s Panels', panels.length)}
					</small>
					{panels.length > 1 && (
						<div
							className="ns-tabs"
							role="group"
							aria-label={t('Panel')}
						>
							{panels.map(panel => (
								<button
									key={panel.id}
									type="button"
									aria-pressed={panel.id === editing.id}
									className={`ns-tab${panel.id === editing.id ? ' on' : ''}`}
									onClick={() => setPanelId(panel.id)}
								>
									<span
										className={`ns-dot${online[panel.id] ? ' ok' : ''}`}
										role="img"
										aria-label={online[panel.id] ? 'online' : 'offline'}
									/>
									{panel.name || panel.id}
									{ownAreas(panel).length > 0 && (
										<small title={t('Eigene Einstellungen: %s', ownAreas(panel).join(', '))}>
											{t('%s eigen', ownAreas(panel).length)}
										</small>
									)}
								</button>
							))}
						</div>
					)}
					{updates.length > 0 && (
						<button
							type="button"
							className="ns-update-note"
							onClick={() => {
								setPanelId(updates[0].id);
								setSection('panels');
								setFromTile(false);
								startChosen.current = true;
							}}
						>
							{updates.length === 1
								? t('Update verfügbar: %s auf „%s“', UPDATE_NAMES[updates[0].what](), updates[0].name)
								: t('%s Updates verfügbar', updates.length)}
						</button>
					)}
					{unsaved.length > 0 && (
						<p
							className="ns-unsaved"
							role="status"
						>
							{t('Nicht gespeichert: Das Panel zeigt Änderungen erst nach „Speichern“.')}
						</p>
					)}
					<div className="ns-status">
						<span className={`ns-dot ${status.tone}`} />
						{status.text}
					</div>
				</header>
				<div className="ns-body">
					<nav
						className="ns-nav"
						aria-label={t('Bereiche')}
					>
						{SECTIONS.map(s => (
							<button
								key={s.key}
								type="button"
								aria-current={section === s.key ? 'page' : undefined}
								className={`ns-nav-item${section === s.key ? ' active' : ''}`}
								onClick={() => {
									setSection(s.key);
									setFromTile(false);
									startChosen.current = true;
								}}
							>
								<span
									className="ns-nav-icon ns-mdi"
									aria-hidden="true"
								>
									{symbolGlyph(s.icon)}
								</span>
								<span>
									<b>{s.label}</b>
									<small>{s.sub}</small>
								</span>
								{navGroup(s.key) && editing.own[navGroup(s.key)!] && (
									<em className="own">{t('eigen')}</em>
								)}
								{unsaved.includes(s.key) && (
									<i
										className="ns-unsaved-mark"
										title={t('Nicht gespeicherte Änderungen')}
									>
										<span className="ns-sr">{t('nicht gespeichert')}</span>
									</i>
								)}
							</button>
						))}
					</nav>
					<main>
						{scope}
						{/* every area stays mounted: its selection and open editor survive a change of area */}
						{SECTIONS.map(s => (
							<div
								key={s.key}
								hidden={s.key !== section}
							>
								{content[s.key]}
							</div>
						))}
					</main>
				</div>
				{pick !== null && (
					<SelectID
						key="select-any-state"
						socket={props.socket}
						themeName={props.themeName}
						themeType={props.themeType}
						theme={props.theme}
						title={t('Datenpunkt wählen')}
						selected={pick.current}
						onClose={() => setPick(null)}
						onOk={selectedId => {
							const id = Array.isArray(selectedId) ? selectedId[0] : selectedId;
							pick.apply(id ?? '');
							setPick(null);
						}}
					/>
				)}
				{confirmDialog}
			</div>
		</LiveProvider>
	);
}
