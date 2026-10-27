import React, { useState } from 'react';
import Button from '@material-ui/core/Button';
import TextField from '@material-ui/core/TextField';
import Typography from '@material-ui/core/Typography';
import { useTheme } from '@material-ui/core/styles';
import SelectID from '@iobroker/adapter-react/Dialogs/SelectID';
import type Connection from '@iobroker/adapter-react/Connection';
import { MAX_TILES } from '../../../src/lib/panel';
import { parseRooms } from '../../../src/lib/floorplan';
import { serializeRooms } from '../../../src/lib/editor-model';
import FloorplanEditor from './floorplan-editor';

interface Tile {
	label: string;
	stateId: string;
}

interface SettingsProps {
	native: Record<string, any>;
	onChange: (attr: string, value: any) => void;
	socket: Connection;
	themeName: string;
	themeType: string;
}

/**
 * The adapter settings page: connection, tiles and the floor plan editor.
 *
 * @param props native config and change handler
 */
export default function Settings(props: SettingsProps): React.JSX.Element {
	const { native, onChange } = props;
	const textColor = useTheme().palette.text.primary;
	const section: React.CSSProperties = { margin: '28px 0 8px', color: textColor, fontWeight: 600 };
	const [pickTile, setPickTile] = useState<number | null>(null);

	const tiles: Tile[] = native.tiles ?? [];
	const setTiles = (next: Tile[]): void => onChange('tiles', next);
	const rooms = parseRooms(native.rooms ?? '');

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

	return (
		<div style={{ padding: '16px 16px 120px', maxWidth: 1000 }}>
			<Typography
				variant="h6"
				style={section}
			>
				Verbindung
			</Typography>
			{text('mqttUrl', 'MQTT-Broker (URL)', 'z. B. mqtt://192.168.1.10:1883')}
			{text('panelTopic', 'Panel-Topic', 'Tasmota-Topic des Panels, im Simulator nspanel_dev')}
			<br />
			{text('mqttUser', 'Benutzer')}
			{text('mqttPassword', 'Passwort', undefined, 'password')}

			<Typography
				variant="h6"
				style={section}
			>
				Kacheln (maximal {MAX_TILES})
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
						onClick={() => setPickTile(i)}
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
			{pickTile !== null && (
				<SelectID
					key="select-tile-state"
					socket={props.socket}
					themeName={props.themeName}
					themeType={props.themeType}
					title="Datenpunkt wählen"
					selected={tiles[pickTile]?.stateId ?? ''}
					onClose={() => setPickTile(null)}
					onOk={selectedId => {
						const id = Array.isArray(selectedId) ? selectedId[0] : selectedId;
						setTiles(tiles.map((t, j) => (j === pickTile ? { ...t, stateId: id ?? '' } : t)));
						setPickTile(null);
					}}
				/>
			)}

			<Typography
				variant="h6"
				style={section}
			>
				Grundriss
			</Typography>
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
				rooms={rooms.rooms}
				onChange={next => onChange('rooms', serializeRooms(next))}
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
					helperText="Leer = Beispiel-Grundriss. Räume: {id, name, rects: [[x, y, b, h]], stateId}; Fläche 448 × 244 Pixel."
					inputProps={{ style: { fontFamily: 'monospace', fontSize: 12 } }}
					onChange={e => onChange('rooms', e.target.value)}
				/>
			</details>
		</div>
	);
}
