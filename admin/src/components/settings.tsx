import React, { useState } from 'react';
import Button from '@material-ui/core/Button';
import MenuItem from '@material-ui/core/MenuItem';
import Tab from '@material-ui/core/Tab';
import Tabs from '@material-ui/core/Tabs';
import TextField from '@material-ui/core/TextField';
import Typography from '@material-ui/core/Typography';
import { useTheme } from '@material-ui/core/styles';
import SelectID from '@iobroker/adapter-react/Dialogs/SelectID';
import type Connection from '@iobroker/adapter-react/Connection';
import { MAX_TILES } from '../../../src/lib/panel';
import { floorNames, floorOf, MAX_FLOORS, parseRooms, type RoomConfig } from '../../../src/lib/floorplan';
import { serializeRooms } from '../../../src/lib/editor-model';
import { resolveWeather, WEATHER_DAYS, WEATHER_PRESETS } from '../../../src/lib/weather';
import FloorplanEditor from './floorplan-editor';

interface Tile {
	label: string;
	stateId: string;
}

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
}

const CUSTOM = 'custom';

/**
 * The adapter settings page with tabs: connection, tiles, floor plan, screensaver.
 *
 * @param props native config and change handler
 */
export default function Settings(props: SettingsProps): React.JSX.Element {
	const { native, onChange, onChangeMany } = props;
	const textColor = useTheme().palette.text.primary;
	const section: React.CSSProperties = { margin: '8px 0', color: textColor, fontWeight: 600 };
	const [tab, setTab] = useState(0);
	const [floorIndex, setFloorIndex] = useState(0);
	const [pick, setPick] = useState<{ current: string; apply: (id: string) => void } | null>(null);

	const tiles: Tile[] = native.tiles ?? [];
	const setTiles = (next: Tile[]): void => onChange('tiles', next);
	const rooms = parseRooms(native.rooms ?? '');

	// floors: the rooms of one floor are edited at a time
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
		<TextField
			label={label}
			helperText={help}
			type={type}
			value={native[attr] ?? ''}
			style={{ marginRight: 16, marginBottom: 8, minWidth: 280 }}
			onChange={e => onChange(attr, e.target.value)}
		/>
	);

	// text field with a button that opens the datapoint dialog; read-only for presets
	const idField = (label: string, value: string, set: (id: string) => void, width = 300): React.JSX.Element => (
		<div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, marginRight: 12, marginBottom: 6 }}>
			<TextField
				label={label}
				value={value}
				disabled={!custom}
				style={{ width }}
				onChange={e => set(e.target.value)}
			/>
			{custom && (
				<Button
					size="small"
					variant="outlined"
					onClick={() => setPick({ current: value, apply: set })}
				>
					…
				</Button>
			)}
		</div>
	);

	const connection = (
		<>
			{text('mqttUrl', 'MQTT-Broker (URL)', 'z. B. mqtt://192.168.1.10:1883')}
			{text('panelTopic', 'Panel-Topic', 'Tasmota-Topic des Panels, im Simulator nspanel_dev')}
			<br />
			{text('mqttUser', 'Benutzer')}
			{text('mqttPassword', 'Passwort', undefined, 'password')}
		</>
	);

	const tileList = (
		<>
			<Typography
				variant="body2"
				style={{ ...section, fontWeight: 400 }}
			>
				Maximal {MAX_TILES} Kacheln.
			</Typography>
			{tiles.map((tile, i) => (
				<div
					key={i}
					style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}
				>
					<TextField
						label="Beschriftung"
						value={tile.label}
						style={{ width: 180 }}
						onChange={e => setTiles(tiles.map((t, j) => (j === i ? { ...t, label: e.target.value } : t)))}
					/>
					<TextField
						label="Datenpunkt (boolean)"
						value={tile.stateId}
						style={{ flex: 1, minWidth: 260 }}
						onChange={e => setTiles(tiles.map((t, j) => (j === i ? { ...t, stateId: e.target.value } : t)))}
					/>
					<Button
						size="small"
						variant="outlined"
						onClick={() =>
							setPick({
								current: tile.stateId,
								apply: id => setTiles(tiles.map((t, j) => (j === i ? { ...t, stateId: id } : t))),
							})
						}
					>
						Wählen…
					</Button>
					<Button
						size="small"
						title="Kachel löschen"
						onClick={() => setTiles(tiles.filter((_, j) => j !== i))}
					>
						✕
					</Button>
				</div>
			))}
			<Button
				size="small"
				variant="outlined"
				disabled={tiles.length >= MAX_TILES}
				onClick={() => setTiles([...tiles, { label: '', stateId: '' }])}
			>
				Kachel hinzufügen
			</Button>
		</>
	);

	const floorplan = (
		<>
			{text('planTitle', 'Titel der Seite', 'Steht links oben, z. B. HAUS')}
			<div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8, margin: '8px 0 16px' }}>
				{floors.map((name, i) => (
					<Button
						key={i}
						variant={name === floor ? 'contained' : 'outlined'}
						color="primary"
						size="small"
						onClick={() => setFloorIndex(i)}
					>
						{name}
					</Button>
				))}
				<Button
					size="small"
					variant="outlined"
					disabled={floors.length >= MAX_FLOORS}
					onClick={() => {
						onChange('floors', [...floors, `Etage ${floors.length + 1}`]);
						setFloorIndex(floors.length);
					}}
				>
					+ Etage
				</Button>
				<TextField
					label="Name dieser Etage"
					value={floor}
					style={{ width: 160, marginLeft: 16 }}
					onChange={e => renameFloor(e.target.value)}
				/>
				<Button
					size="small"
					variant="outlined"
					disabled={floors.length <= 1 || floorRooms.length > 0}
					title="Nur möglich, wenn die Etage keine Räume hat"
					onClick={() => {
						onChange(
							'floors',
							floors.filter(f => f !== floor),
						);
						setFloorIndex(0);
					}}
				>
					Etage löschen
				</Button>
			</div>
			{rooms.error && (
				<Typography
					color="error"
					variant="body2"
				>
					Der gespeicherte Grundriss ist ungültig ({rooms.error}). Es wird der Beispiel-Grundriss gezeigt;
					sobald du etwas änderst, wird er überschrieben.
				</Typography>
			)}
			<FloorplanEditor
				key={floor}
				rooms={floorRooms}
				onChange={editFloor}
				socket={props.socket}
				themeName={props.themeName}
				themeType={props.themeType}
			/>
			<details style={{ marginTop: 16, color: textColor }}>
				<summary style={{ color: textColor, cursor: 'pointer', padding: '4px 0' }}>
					Grundriss als JSON (für Fortgeschrittene, Sichern und Teilen)
				</summary>
				<TextField
					multiline
					minRows={8}
					fullWidth
					variant="outlined"
					value={native.rooms ?? ''}
					helperText="Leer = Beispiel-Grundriss. Räume: {id, name, floor, rects: [[x, y, b, h]], stateId, tempId, windowIds: []}; Fläche 448 × 244 Pixel."
					inputProps={{ style: { fontFamily: 'monospace', fontSize: 12 } }}
					onChange={e => onChange('rooms', e.target.value)}
				/>
			</details>
		</>
	);

	const saver = (
		<>
			{text('saverTimeout', 'Start nach (Sekunden)', '0 = nie', 'number')}
			{text('dimActive', 'Helligkeit in Benutzung (%)', undefined, 'number')}
			{text('dimSaver', 'Helligkeit im Schoner (%)', undefined, 'number')}

			<Typography
				variant="subtitle1"
				style={{ ...section, marginTop: 24 }}
			>
				Wetter
			</Typography>
			<TextField
				select
				label="Quelle"
				value={source}
				style={{ marginRight: 16, marginBottom: 8, minWidth: 280 }}
				onChange={e => onChange('weatherSource', e.target.value)}
			>
				{Object.entries(WEATHER_PRESETS).map(([key, preset]) => (
					<MenuItem
						key={key}
						value={key}
					>
						{preset.label}
					</MenuItem>
				))}
				<MenuItem value={CUSTOM}>Benutzerdefiniert (eigene Datenpunkte)</MenuItem>
			</TextField>
			{!custom && (
				<TextField
					label="Instanz"
					type="number"
					value={instance}
					style={{ marginBottom: 8, width: 100 }}
					onChange={e => onChange('weatherInstance', Number(e.target.value))}
				/>
			)}
			<Typography
				variant="body2"
				style={{ color: textColor, margin: '4px 0 12px' }}
			>
				{custom
					? 'Datenpunkte selbst wählen. Das Icon sollte ein Name wie clear-day, rain oder cloudy sein.'
					: 'Die Datenpunkte ergeben sich aus der Quelle. Für einen anderen Wetter-Adapter „Benutzerdefiniert“ wählen.'}
			</Typography>
			<div style={{ display: 'flex', flexWrap: 'wrap' }}>
				{idField('Temperatur jetzt', shown.tempId, id => onChange('weatherTempId', id))}
				{idField('Icon jetzt', shown.iconId, id => onChange('weatherIconId', id))}
				{idField('Text jetzt (optional)', shown.textId, id => onChange('weatherTextId', id))}
			</div>
			<div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end' }}>
				{idField('Gefühlte Temperatur (optional)', shown.feelsId, id => onChange('weatherFeelsId', id))}
				{idField('Windgeschwindigkeit (optional)', shown.windId, id => onChange('weatherWindId', id))}
				<TextField
					select
					label="Einheit des Winddatenpunkts"
					value={shown.windUnit}
					style={{ marginBottom: 6, minWidth: 220 }}
					onChange={e => onChange('weatherWindUnit', e.target.value)}
				>
					<MenuItem value="ms">m/s</MenuItem>
					<MenuItem value="kmh">km/h</MenuItem>
					<MenuItem value="mph">mph</MenuItem>
				</TextField>
			</div>
			<Typography
				variant="body2"
				style={{ color: textColor, margin: '8px 0' }}
			>
				Vorhersage: Tag 1 ist heute, danach folgen die nächsten Tage.
			</Typography>
			{(custom ? customDays : shown.days).map((day, i) => (
				<div
					key={i}
					style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end' }}
				>
					<Typography
						variant="body2"
						style={{ color: textColor, width: 48, marginBottom: 12 }}
					>
						Tag {i + 1}
					</Typography>
					{idField('Icon', day.iconId, id => setDay(i, 'iconId', id), 260)}
					{idField('Minimum', day.minId, id => setDay(i, 'minId', id), 260)}
					{idField('Maximum', day.maxId, id => setDay(i, 'maxId', id), 260)}
				</div>
			))}
		</>
	);

	const pages = [connection, tileList, floorplan, saver];

	return (
		<div style={{ padding: '0 16px 120px', maxWidth: 1000 }}>
			<Tabs
				value={tab}
				onChange={(_, value: number) => setTab(value)}
				indicatorColor="primary"
				textColor="primary"
				style={{ marginBottom: 16 }}
			>
				<Tab label="Verbindung" />
				<Tab label="Kacheln" />
				<Tab label="Grundriss" />
				<Tab label="Bildschirmschoner" />
			</Tabs>
			{pages[tab]}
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
