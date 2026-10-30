import React, { useEffect, useState } from 'react';
import SelectID from '@iobroker/adapter-react/Dialogs/SelectID';
import type Connection from '@iobroker/adapter-react/Connection';
import { floorNames, floorOf, MAX_FLOORS, parseRooms, titleFits, type RoomConfig } from '../../../src/lib/floorplan';
import { serializeRooms } from '../../../src/lib/editor-model';
import { resolveWeather, WEATHER_DAYS, WEATHER_PRESETS } from '../../../src/lib/weather';
import { parsePages, serializePages } from '../../../src/lib/pages';
import {
	PANEL_GROUPS,
	panelPath,
	panelsOf,
	routeChanges,
	settingsFor,
	withOwnGroup,
	type PanelEntry,
	type PanelGroup,
} from '../../../src/lib/panelconfig';
import { DEFAULT_THEME, normalizeAccent, onAccentColor } from '../../../src/lib/protocol';
import FloorplanEditor from './floorplan-editor';
import PagesEditor from './pages-editor';
import PanelsEditor from './panels-editor';

interface WeatherDay {
	iconId: string;
	minId: string;
	maxId: string;
}

interface SettingsProps {
	native: Record<string, any>;
	onChange: (attr: string, value: any) => void;
	onChangeMany: (entries: [string, any][]) => void;
	socket: Connection;
	themeName: string;
	themeType: string;
	adapterName: string;
	instance: number;
}

const CUSTOM = 'custom';

const SECTIONS = [
	{ key: 'connection', label: 'Verbindung', icon: '🔌', sub: 'MQTT & Updates' },
	{ key: 'panels', label: 'Panels', icon: '📟', sub: 'Status, Tasten, Startseite' },
	{ key: 'plan', label: 'Grundriss', icon: '🏠', sub: 'Etagen & Kacheln' },
	{ key: 'pages', label: 'Seiten', icon: '📄', sub: 'Menü, Müll, eigene Seiten' },
	{ key: 'display', label: 'Anzeige', icon: '🎨', sub: 'Farbe, Schoner, Nacht' },
	{ key: 'weather', label: 'Wetter', icon: '🌤', sub: 'Quelle & Datenpunkte' },
	{ key: 'backup', label: 'Import / Export', icon: '💾', sub: 'Sichern & Teilen' },
] as const;

type Section = (typeof SECTIONS)[number]['key'];

/** area of the panel settings a section edits */
const SECTION_GROUP: Partial<Record<Section, PanelGroup>> = {
	plan: 'plan',
	pages: 'pages',
	display: 'display',
	weather: 'weather',
	backup: 'plan',
};

const ACCENTS = [
	{ name: 'Orange', color: DEFAULT_THEME.accent },
	{ name: 'Rot', color: '#EF4444' },
	{ name: 'Pink', color: '#EC4899' },
	{ name: 'Violett', color: '#8B5CF6' },
	{ name: 'Blau', color: '#3B82F6' },
	{ name: 'Türkis', color: '#14B8A6' },
	{ name: 'Grün', color: '#34C759' },
	{ name: 'Gelb', color: '#FFD60A' },
];

/**
 * The adapter settings page: header with connection status, navigation on the left, content cards on the right.
 *
 * @param props native config and change handlers
 */
export default function Settings(props: SettingsProps): React.JSX.Element {
	const stored = props.native;
	const panels = panelsOf(stored);
	const [panelId, setPanelId] = useState(panels[0].id);
	const editing: PanelEntry = panels.find(panel => panel.id === panelId) ?? panels[0];
	// what the editors see: the shared settings, covered by what the panel keeps for itself
	const native = settingsFor(stored, editing);
	const onChangeMany = (entries: [string, any][]): void =>
		props.onChangeMany(routeChanges(panels, editing.id, entries));
	const onChange = (attr: string, value: any): void => onChangeMany([[attr, value]]);
	const setOwn = (group: PanelGroup, on: boolean): void =>
		props.onChange(
			'panels',
			panels.map(panel => (panel.id === editing.id ? withOwnGroup(stored, panel, group, on) : panel)),
		);
	const [section, setSection] = useState<Section>('plan');
	const [floorIndex, setFloorIndex] = useState(0);
	// the dev-server creates demo datapoints: then demo pages can be added
	const [demo, setDemo] = useState(false);
	const [pageFocus, setPageFocus] = useState<string | undefined>();
	const [pick, setPick] = useState<{ current: string; apply: (id: string) => void } | null>(null);
	const [connected, setConnected] = useState<boolean | null>(null);
	const [online, setOnline] = useState<Record<string, boolean>>({});
	const panelIds = panels.map(panel => panel.id).join();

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
			for (const panel of panels) {
				props.socket
					.getState(`${props.adapterName}.${props.instance}.${panelPath(panel.id)}.info.online`)
					.then(state => alive && setOnline(old => ({ ...old, [panel.id]: state?.val === true })))
					.catch(() => undefined);
			}
		};
		read();
		const timer = setInterval(read, 5000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [props.socket, props.adapterName, props.instance, panelIds]);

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
	const renameFloor = (name: string): void =>
		onChangeMany([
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

	const text = (attr: string, label: string, help?: string, type?: string): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<input
				type={type}
				value={native[attr] ?? ''}
				onChange={e => onChange(attr, type === 'number' ? Number(e.target.value) : e.target.value)}
			/>
			{help && <small>{help}</small>}
		</label>
	);

	// text field with a button for the datapoint dialog; read-only for presets
	const idField = (label: string, value: string, set: (id: string) => void): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<div className="ns-pick">
				<input
					value={value}
					disabled={!custom}
					onChange={e => set(e.target.value)}
				/>
				{custom && (
					<button
						type="button"
						className="ns-btn"
						onClick={() => setPick({ current: value, apply: set })}
					>
						…
					</button>
				)}
			</div>
		</label>
	);

	const connection = (
		<div className="ns-card">
			<h2>Verbindung</h2>
			<p className="ns-hint">Der MQTT-Broker, über den Adapter und Panels (Tasmota) miteinander sprechen.</p>
			<div className="ns-grid">
				{text('mqttUrl', 'MQTT-Broker (URL)', 'z. B. mqtt://192.168.1.10:1883')}
				{text('mqttUser', 'Benutzer')}
				{text('mqttPassword', 'Passwort', undefined, 'password')}
			</div>
			<h3>Updates</h3>
			<p className="ns-hint">Die Panels holen Updates per HTTP direkt vom Adapter.</p>
			<div className="ns-grid">
				{text('updateHost', 'Adresse dieses Rechners', 'leer = automatisch')}
				{text('updatePort', 'Port', 'Muss in der Firewall offen sein, Standard 8099', 'number')}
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
					onChange('floors', [...floors, `Etage ${floors.length + 1}`]);
					setFloorIndex(floors.length);
				}}
			>
				＋ Etage
			</button>
		</>
	);

	const floorSettings = (
		<>
			<h4>Etage „{floor}“</h4>
			<label className="ns-field">
				Name der Etage (max. 4 Zeichen)
				<input
					value={floor}
					maxLength={4}
					onChange={e => renameFloor(e.target.value.slice(0, 4))}
				/>
			</label>
			<label className="ns-field">
				Titel der Seite (links oben)
				<input
					value={native.planTitle ?? ''}
					onChange={e => onChange('planTitle', e.target.value)}
				/>
				{!titleFits(native.planTitle ?? '', floors.length) && (
					<small className="ns-warn">⚠ Zu lang, wird auf dem Panel abgeschnitten.</small>
				)}
			</label>
			<button
				type="button"
				className="ns-btn danger"
				disabled={floors.length <= 1 || floorRooms.length > 0}
				title="Nur möglich, wenn die Etage keine Kacheln hat"
				onClick={() => {
					onChange(
						'floors',
						floors.filter(f => f !== floor),
					);
					setFloorIndex(0);
				}}
			>
				Etage löschen
			</button>
		</>
	);

	const plan = (
		<div className="ns-card">
			<h2>Grundriss</h2>
			<p className="ns-hint">
				So sieht die Seite auf dem Panel aus (440 × 240 px). Kacheln zeichnen, anklicken und rechts ihre
				Datenpunkte festlegen.
			</p>
			{rooms.error && (
				<div className="ns-error">
					Der gespeicherte Grundriss ist ungültig ({rooms.error}). Es wird der Beispiel-Grundriss gezeigt;
					sobald du etwas änderst, wird er überschrieben.
				</div>
			)}
			<FloorplanEditor
				key={floorIndex}
				rooms={floorRooms}
				pages={pages.pages}
				onOpenPage={id => {
					setPageFocus(id);
					setSection('pages');
				}}
				onChange={editFloor}
				onPick={(current, apply) => setPick({ current, apply })}
				toolbarStart={floorBar}
				idlePanel={floorSettings}
			/>
		</div>
	);

	const pagesSection = (
		<PagesEditor
			pages={pages.pages}
			rooms={rooms.rooms}
			focusId={pageFocus}
			demo={demo}
			onChange={next => onChange('pages', serializePages(next))}
			onPick={(current, apply) => setPick({ current, apply })}
		/>
	);

	const accent = normalizeAccent(native.accent);

	const display = (
		<>
			<div className="ns-card">
				<h2>Akzentfarbe</h2>
				<p className="ns-hint">
					Aktive Kacheln und Markierungen. Text und Symbole darauf wechseln automatisch zwischen hell und
					dunkel. Die Boot-Animation bleibt orange, bis der Adapter sich zum ersten Mal meldet.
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
						Eigene Farbe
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
						Licht an
					</span>
				</div>
			</div>
			<div className="ns-card">
				<h2>Bildschirmschoner</h2>
				<p className="ns-hint">Uhr und Wetter, wenn niemand das Panel benutzt.</p>
				<div className="ns-grid">
					{text('saverTimeout', 'Start nach (Sekunden)', '0 = nie', 'number')}
					{text('dimActive', 'Helligkeit in Benutzung (%)', undefined, 'number')}
					{text('dimSaver', 'Helligkeit im Schoner (%)', undefined, 'number')}
				</div>
			</div>
			<div className="ns-card">
				<h2>Nachtabschaltung</h2>
				<p className="ns-hint">
					Zwischen den beiden Uhrzeiten ist die Anzeige aus. Ein Antippen weckt das Panel kurz auf, die Tasten
					und Relais laufen weiter.
				</p>
				<div className="ns-switchrow">
					<span>Nachtabschaltung benutzen</span>
					<button
						type="button"
						role="switch"
						aria-checked={native.nightOff === true}
						aria-label="Nachtabschaltung benutzen"
						className={`ns-switch${native.nightOff === true ? ' on' : ''}`}
						onClick={() => onChange('nightOff', native.nightOff !== true)}
					>
						<span />
					</button>
				</div>
				<div className="ns-grid">
					{text('nightFrom', 'Aus ab (Uhrzeit)', 'z. B. 23:00', 'time')}
					{text('nightTo', 'An ab (Uhrzeit)', 'z. B. 06:00', 'time')}
					{text('nightWake', 'Antippen weckt für (Sekunden)', '0 = bleibt dunkel', 'number')}
				</div>
			</div>
		</>
	);

	const weather = (
		<div className="ns-card">
			<h2>Wetter</h2>
			<p className="ns-hint">
				{custom
					? 'Datenpunkte selbst wählen. Das Icon sollte ein Name wie clear-day, rain oder cloudy sein.'
					: 'Die Datenpunkte ergeben sich aus der Quelle. Für einen anderen Wetter-Adapter „Benutzerdefiniert“ wählen.'}
			</p>
			<div className="ns-grid">
				<label className="ns-field">
					Quelle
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
						<option value={CUSTOM}>Benutzerdefiniert (eigene Datenpunkte)</option>
					</select>
				</label>
				{!custom && (
					<label className="ns-field">
						Instanz
						<input
							type="number"
							value={instance}
							onChange={e => onChange('weatherInstance', Number(e.target.value))}
						/>
					</label>
				)}
			</div>
			{custom && (
				<>
					<h3>Jetzt</h3>
					<div className="ns-grid">
						{idField('Temperatur', shown.tempId, id => onChange('weatherTempId', id))}
						{idField('Icon', shown.iconId, id => onChange('weatherIconId', id))}
						{idField('Text (optional)', shown.textId, id => onChange('weatherTextId', id))}
						{idField('Gefühlte Temperatur (optional)', shown.feelsId, id => onChange('weatherFeelsId', id))}
						{idField('Windgeschwindigkeit (optional)', shown.windId, id => onChange('weatherWindId', id))}
						<label className="ns-field">
							Einheit des Winddatenpunkts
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
					<h3>Vorhersage (Tag 1 = heute)</h3>
					{(custom ? customDays : shown.days).map((day, i) => (
						<div
							key={i}
							className="ns-day"
						>
							<strong style={{ paddingBottom: 8 }}>Tag {i + 1}</strong>
							{idField('Icon', day.iconId, id => setDay(i, 'iconId', id))}
							{idField('Minimum', day.minId, id => setDay(i, 'minId', id))}
							{idField('Maximum', day.maxId, id => setDay(i, 'maxId', id))}
						</div>
					))}
				</>
			)}
		</div>
	);

	const backup = (
		<div className="ns-card">
			<h2>Import / Export</h2>
			<p className="ns-hint">
				Der Grundriss als JSON zum Sichern und Teilen. Leer = Beispiel-Grundriss. Kacheln: id, name, floor,
				rects [[x, y, b, h]], stateId, tempId, windowIds.
			</p>
			<textarea
				rows={16}
				value={native.rooms ?? ''}
				onChange={e => onChange('rooms', e.target.value)}
			/>
		</div>
	);

	const panelsSection = (
		<PanelsEditor
			panels={panels}
			selected={editing}
			onSelect={setPanelId}
			onChange={next => props.onChange('panels', next)}
			onOwn={setOwn}
			pages={pages.pages}
			onPick={(current, apply) => setPick({ current, apply })}
			socket={props.socket}
			adapterName={props.adapterName}
			instance={props.instance}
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

	const group = SECTION_GROUP[section];
	// with several panels every area says for whom the changes count
	const scope = group && panels.length > 1 && (
		<div className="ns-scope">
			<span>
				{editing.own[group]
					? `${PANEL_GROUPS[group].label}: eigene Einstellungen, gelten nur für „${editing.name}“.`
					: `${PANEL_GROUPS[group].label}: gemeinsam, Änderungen gelten für alle Panels ohne eigene Einstellungen.`}
			</span>
			<button
				type="button"
				role="switch"
				aria-checked={!!editing.own[group]}
				aria-label="Eigene Einstellungen"
				className={`ns-switch${editing.own[group] ? ' on' : ''}`}
				onClick={() => setOwn(group, !editing.own[group])}
			>
				<span />
			</button>
		</div>
	);

	return (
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
				<h1>NSPanel UI</h1>
				<small>
					{props.adapterName}.{props.instance} ·{' '}
					{panels.length === 1 ? editing.topic || '—' : `${panels.length} Panels`}
				</small>
				{panels.length > 1 && (
					<div
						className="ns-tabs"
						role="tablist"
						aria-label="Panel"
					>
						{panels.map(panel => (
							<button
								key={panel.id}
								type="button"
								role="tab"
								aria-selected={panel.id === editing.id}
								className={`ns-tab${panel.id === editing.id ? ' on' : ''}`}
								onClick={() => setPanelId(panel.id)}
							>
								<span className={`ns-dot${online[panel.id] ? ' ok' : ''}`} />
								{panel.name || panel.id}
							</button>
						))}
					</div>
				)}
				<div className="ns-status">
					<span className={`ns-dot${connected === true ? ' ok' : connected === false ? ' bad' : ''}`} />
					{connected === true
						? 'Broker verbunden'
						: connected === false
							? 'Broker getrennt'
							: 'Status unbekannt'}
				</div>
			</header>
			<div className="ns-body">
				<div className="ns-nav">
					{SECTIONS.map(s => (
						<div
							key={s.key}
							role="button"
							tabIndex={0}
							className={`ns-nav-item${section === s.key ? ' active' : ''}`}
							onClick={() => setSection(s.key)}
							onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setSection(s.key)}
						>
							<span className="ns-nav-icon">{s.icon}</span>
							<span>
								<b>{s.label}</b>
								<small>{s.sub}</small>
							</span>
						</div>
					))}
				</div>
				<main>
					{scope}
					{content[section]}
				</main>
			</div>
			{pick !== null && (
				<SelectID
					key="select-any-state"
					socket={props.socket}
					themeName={props.themeName}
					themeType={props.themeType}
					title="Datenpunkt wählen"
					selected={pick.current}
					onClose={() => setPick(null)}
					onOk={selectedId => {
						const id = Array.isArray(selectedId) ? selectedId[0] : selectedId;
						pick.apply(id ?? '');
						setPick(null);
					}}
				/>
			)}
		</div>
	);
}
