import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import { themeOf } from '../../../src/lib/draw';
import type { RoomTileConfig } from '../../../src/lib/floorplan';
import type { PageConfig, RobotConfig, RobotRoomConfig } from '../../../src/lib/pages';
import {
	allRobotRooms,
	buildRobotPage,
	isValetudo,
	newRobotMemory,
	robotCommands,
	robotState,
	valetudoBase,
} from '../../../src/lib/robotpage';
import { useConfirm } from './confirm';
import DrawnPreview from './drawn-preview';
import EditorHeader from './editor-header';
import Empty from './empty';
import IdField from './id-field';
import { useLive } from './live';
import PreviewFrame from './preview-frame';
import Switch from './switch';
import TextField from './text-field';
import { t } from '../../../src/lib/i18n';

interface Props {
	page: PageConfig;
	accent: string;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	/** adds a tile page with these tiles */
	onTilePage: (tiles: RoomTileConfig[]) => void;
	socket: Connection;
}

/** letters of a room name that surely fit on its tile */
const NAME_LETTERS = 16;

type FieldProps = Pick<Props, 'onPick'> & {
	config: RobotConfig;
	patch: (changes: Partial<RobotConfig>) => void;
};

/** states with own values */
function ownStates(): { key: keyof NonNullable<RobotConfig['values']>; label: string }[] {
	return [
		{ key: 'cleaning', label: t('Werte für „saugt“') },
		{ key: 'paused', label: t('Werte für „Pause“') },
		{ key: 'returning', label: t('Werte für „Rückweg“') },
		{ key: 'docked', label: t('Werte für „Station“') },
		{ key: 'idle', label: t('Werte für „bereit“') },
		{ key: 'error', label: t('Werte für „Fehler“') },
	];
}

function OwnFields({ config, patch, onPick }: FieldProps): React.JSX.Element {
	const [confirm, confirmDialog] = useConfirm();
	const rooms = config.rooms ?? [];
	const setRooms = (next: RobotRoomConfig[]): void => patch({ rooms: next });
	const patchRoom = (index: number, changes: Partial<RobotRoomConfig>): void =>
		setRooms(rooms.map((room, i) => (i === index ? { ...room, ...changes } : room)));
	const commands: { key: 'pause' | 'resume' | 'stop' | 'home'; label: string; help?: string }[] = [
		{ key: 'pause', label: t('Pause (optional)') },
		{ key: 'resume', label: t('Weiter (optional)'), help: t('Leer = Pause wird noch einmal geschrieben.') },
		{ key: 'stop', label: t('Stop (optional)') },
		{ key: 'home', label: t('Zur Station (optional)') },
	];
	return (
		<>
			<h3>
				{t('Räume')} ({rooms.length})
			</h3>
			{rooms.map((room, i) => (
				<div
					key={i}
					className="ns-sub"
				>
					<div className="ns-fields">
						<TextField
							label={t('Name')}
							value={room.name}
							limit={NAME_LETTERS}
							onChange={name => patchRoom(i, { name })}
						/>
						<IdField
							label={t('Datenpunkt zum Starten')}
							value={room.id}
							onChange={id => patchRoom(i, { id })}
							onPick={onPick}
						/>
						<TextField
							label={t('Geschriebener Wert (optional)')}
							value={room.value}
							limit={200}
							hard
							placeholder="true"
							help={t('Leer = kurz true, wie ein Taster.')}
							onChange={value => patchRoom(i, { value: value || undefined })}
						/>
					</div>
					<div className="ns-chips">
						<button
							type="button"
							className="ns-btn"
							disabled={i === 0}
							aria-label={t('%s nach oben', room.name)}
							onClick={() => setRooms(moved(rooms, i, i - 1))}
						>
							▲
						</button>
						<button
							type="button"
							className="ns-btn"
							disabled={i === rooms.length - 1}
							aria-label={t('%s nach unten', room.name)}
							onClick={() => setRooms(moved(rooms, i, i + 1))}
						>
							▼
						</button>
						<button
							type="button"
							className="ns-btn danger"
							onClick={() =>
								confirm({
									title: t('Raum „%s“ löschen?', room.name || t('ohne Name')),
									text: t('Sein Datenpunkt geht verloren.'),
									ok: t('Löschen'),
									run: () => setRooms(rooms.filter((_, j) => j !== i)),
								})
							}
						>
							{t('Raum löschen')}
						</button>
					</div>
				</div>
			))}
			{rooms.length === 0 ? (
				<Empty
					text={t('Noch kein Raum. Ein Raum startet mit einem Datenpunkt die Reinigung, etwa ein Taster.')}
					action={t('＋ Erster Raum')}
					onAction={() => setRooms([{ name: t('Raum 1') }])}
				/>
			) : (
				<button
					type="button"
					className="ns-btn"
					onClick={() => setRooms([...rooms, { name: t('Raum %s', rooms.length + 1) }])}
				>
					{t('＋ Raum')}
				</button>
			)}
			<h3>{t('Zustand')}</h3>
			<div className="ns-fields">
				<IdField
					label={t('Status (optional)')}
					value={config.statusId}
					onChange={id => patch({ statusId: id || undefined })}
					onPick={onPick}
					help={t('Ohne Status zeigt die Seite den zuletzt gestarteten Raum.')}
				/>
				{config.statusId && (
					<label className="ns-field">
						{t('Bedeutung der Werte')}
						<select
							value={config.statusMap ?? 'auto'}
							onChange={e => patch({ statusMap: e.target.value as RobotConfig['statusMap'] })}
						>
							<option value="auto">{t('Wörter automatisch erkennen')}</option>
							<option value="roborock">{t('Zahlen von Xiaomi und Roborock')}</option>
							<option value="own">{t('Eigene Werte')}</option>
						</select>
					</label>
				)}
				{config.statusId &&
					config.statusMap === 'own' &&
					ownStates().map(({ key, label }) => (
						<TextField
							key={key}
							label={label}
							value={config.values?.[key]}
							limit={60}
							onChange={value => patch({ values: { ...config.values, [key]: value || undefined } })}
						/>
					))}
				<IdField
					label={t('Akku in % (optional)')}
					value={config.batteryId}
					onChange={id => patch({ batteryId: id || undefined })}
					onPick={onPick}
				/>
				<IdField
					label={t('Aktueller Raum (optional)')}
					value={config.currentId}
					onChange={id => patch({ currentId: id || undefined })}
					onPick={onPick}
					help={t('Name des Raums. Leer = der zuletzt gestartete.')}
				/>
				<IdField
					label={t('Fehlertext (optional)')}
					value={config.errorId}
					onChange={id => patch({ errorId: id || undefined })}
					onPick={onPick}
				/>
			</div>
			<h3>{t('Knöpfe')}</h3>
			<p className="ns-hint">{t('Ohne Datenpunkt fehlt der Knopf auf dem Panel.')}</p>
			<div className="ns-fields">
				{commands.map(({ key, label, help }) => (
					<React.Fragment key={key}>
						<IdField
							label={label}
							value={config[`${key}Id`]}
							onChange={id => patch({ [`${key}Id`]: id || undefined })}
							onPick={onPick}
							help={help}
						/>
						{config[`${key}Id`] ? (
							<TextField
								label={t('Geschriebener Wert (optional)')}
								value={config[`${key}Value`]}
								limit={200}
								hard
								placeholder="true"
								onChange={value => patch({ [`${key}Value`]: value || undefined })}
							/>
						) : (
							<span />
						)}
					</React.Fragment>
				))}
			</div>
			{confirmDialog}
		</>
	);
}

/**
 * The list with one entry at another place.
 *
 * @param list the list
 * @param from where the entry is
 * @param to where it goes
 */
function moved<T>(list: readonly T[], from: number, to: number): T[] {
	const next = [...list];
	next.splice(to, 0, ...next.splice(from, 1));
	return next;
}

function ValetudoFields(
	props: FieldProps & { socket: Connection; live: ReturnType<typeof useLive> },
): React.JSX.Element {
	const { config, patch, onPick, socket, live } = props;
	const [found, setFound] = useState<string[]>([]);
	useEffect(() => {
		let alive = true;
		socket
			.getForeignObjects('*.StatusStateAttribute.status', 'state')
			.then(objects => {
				if (alive) {
					setFound(Object.keys(objects ?? {}).map(valetudoBase));
				}
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [socket]);
	const base = config.base ? valetudoBase(config.base) : '';
	const rooms = allRobotRooms(config, live);
	const hidden = config.hidden ?? [];
	const choose = (id: string): void =>
		patch({ base: valetudoBase(id) || undefined, order: undefined, hidden: undefined });
	return (
		<>
			<h3>{t('Roboter')}</h3>
			{found.length > 0 && (
				<label className="ns-field">
					{t('Gefundene Roboter')}
					<select
						value={found.includes(base) ? base : ''}
						onChange={e => choose(e.target.value)}
					>
						<option value="">{t('Bitte wählen')}</option>
						{found.map(id => (
							<option
								key={id}
								value={id}
							>
								{id}
							</option>
						))}
					</select>
				</label>
			)}
			<IdField
				label={t('Ordner des Roboters')}
				value={config.base}
				onChange={id => patch({ base: id || undefined })}
				onPick={(current, apply) => onPick(current, id => apply(valetudoBase(id)))}
				help={t('Oder irgendeinen Datenpunkt des Roboters wählen, der Rest füllt sich von selbst.')}
				warning={
					base && robotState({ ...config, base }, live) === undefined
						? t('Hier meldet sich kein Valetudo-Roboter.')
						: undefined
				}
			/>
			<h3>
				{t('Räume')} ({rooms.length})
			</h3>
			<p className="ns-hint">
				{rooms.length > 0
					? t('Die Räume und ihre Namen kommen aus Valetudo, neue erscheinen von selbst.')
					: t('Noch keine Räume: In Valetudo müssen die Kartendaten für MQTT eingeschaltet sein.')}
			</p>
			{rooms.map((room, i) => (
				<div
					key={room.key}
					className="ns-robotroom"
				>
					<button
						type="button"
						className="ns-btn"
						disabled={i === 0}
						aria-label={t('%s nach oben', room.name)}
						onClick={() => patch({ order: moved(rooms, i, i - 1).map(entry => entry.key) })}
					>
						▲
					</button>
					<button
						type="button"
						className="ns-btn"
						disabled={i === rooms.length - 1}
						aria-label={t('%s nach unten', room.name)}
						onClick={() => patch({ order: moved(rooms, i, i + 1).map(entry => entry.key) })}
					>
						▼
					</button>
					<Switch
						label={room.name}
						on={!hidden.includes(room.key)}
						onChange={on =>
							patch({
								hidden: on ? hidden.filter(key => key !== room.key) : [...hidden, room.key],
							})
						}
					/>
				</div>
			))}
		</>
	);
}

/**
 * Settings of the robot vacuum page below its preview.
 *
 * @param props page and change handlers
 */
export default function RobotEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const config: RobotConfig = page.robot ?? {};
	const live = useLive();
	const [memory, setMemory] = useState(newRobotMemory);
	const patch = (changes: Partial<RobotConfig>): void => onPatch({ robot: { ...config, ...changes } });
	const valetudo = isValetudo(config);
	const commands = robotCommands(config, live);
	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={props.onBack}
			>
				<span style={{ flexGrow: 1 }} />
				{valetudo && (
					<button
						type="button"
						className={`ns-btn${memory.care ? ' on' : ''}`}
						aria-pressed={memory.care}
						onClick={() => setMemory({ ...memory, care: !memory.care })}
					>
						{t('Pflege zeigen')}
					</button>
				)}
			</EditorHeader>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<DrawnPreview
							page={buildRobotPage(
								{ ...themeOf(props.accent), centered: true },
								page.name,
								config,
								live,
								memory,
							)}
						/>
					</PreviewFrame>
					<p className="ns-hint">{t('Vorschau des Panels, vergrößert, mit Live-Werten.')}</p>
				</div>
				<div className="ns-props">
					<label className="ns-field">
						{t('Art des Roboters')}
						<select
							value={config.kind ?? 'own'}
							onChange={e => patch({ kind: e.target.value as RobotConfig['kind'] })}
						>
							<option value="own">{t('Eigene Datenpunkte')}</option>
							<option value="valetudo">{t('Valetudo (über MQTT)')}</option>
						</select>
					</label>
					{valetudo ? (
						<ValetudoFields
							config={config}
							patch={patch}
							onPick={onPick}
							socket={props.socket}
							live={live}
						/>
					) : (
						<OwnFields
							config={config}
							patch={patch}
							onPick={onPick}
						/>
					)}
					<h3>{t('Taster für Kachelseiten')}</h3>
					<p className="ns-hint">
						{t(
							'In jeder Kachel der Art „Taster“ lassen sich Räume und Knöpfe dieses Roboters auswählen. Oder gleich alle auf eine neue Seite:',
						)}
					</p>
					<button
						type="button"
						className="ns-btn"
						disabled={commands.length === 0}
						onClick={() =>
							props.onTilePage(
								commands.map(({ name, symbol, id, value }, slot) => ({
									type: 'button',
									slot,
									name,
									icon: symbol,
									id,
									writeValue: value,
								})),
							)
						}
					>
						{t('＋ Kachelseite mit Tastern')}
					</button>
				</div>
			</div>
		</div>
	);
}
