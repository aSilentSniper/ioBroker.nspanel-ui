import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	alexaDevices,
	alexaPlayer,
	buildMusicPage,
	CHIP_LETTERS,
	copyFavorites,
	echoOf,
	MAX_FAVORITES,
	MAX_MUSIC_CHIPS,
	mpdPlayer,
	musicMessages,
	sonosPlayer,
	spotifyPlayer,
	squeezeboxPlayer,
	type MusicPage,
} from '../../../src/lib/musicpage';
import type { MusicFavorite, MusicPlayerConfig, PageConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { useConfirm } from './confirm';
import EditorHeader from './editor-header';
import IdField from './id-field';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import TextField from './text-field';
import PanelHeader from './panel-header';
import { t } from '../../../src/lib/i18n';

interface Props {
	page: PageConfig;
	/** all pages: favorites can be taken over from their players */
	pages: PageConfig[];
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	socket: Connection;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)', onAccent: 'var(--panel-on-accent)' };

/** datapoints of a player, grouped: what the page shows, what it controls, rarely needed */
const ID_FIELDS: {
	key: Exclude<keyof MusicPlayerConfig, 'favorites'>;
	label: string;
	group: 'show' | 'control' | 'more';
}[] = [
	{
		key: 'titleId',
		get label(): string {
			return t('Titel');
		},
		group: 'show',
	},
	{
		key: 'artistId',
		get label(): string {
			return t('Interpret');
		},
		group: 'show',
	},
	{
		key: 'albumId',
		get label(): string {
			return t('Album');
		},
		group: 'show',
	},
	{
		key: 'playingId',
		get label(): string {
			return t('Spielt (true/false)');
		},
		group: 'show',
	},
	{
		key: 'positionId',
		get label(): string {
			return t('Position');
		},
		group: 'show',
	},
	{
		key: 'durationId',
		get label(): string {
			return t('Länge');
		},
		group: 'show',
	},
	{
		key: 'volumeId',
		get label(): string {
			return t('Lautstärke');
		},
		group: 'control',
	},
	{
		key: 'playId',
		get label(): string {
			return t('Knopf Play');
		},
		group: 'control',
	},
	{
		key: 'pauseId',
		get label(): string {
			return t('Knopf Pause');
		},
		group: 'control',
	},
	{
		key: 'nextId',
		get label(): string {
			return t('Knopf Weiter');
		},
		group: 'control',
	},
	{
		key: 'prevId',
		get label(): string {
			return t('Knopf Zurück');
		},
		group: 'control',
	},
	{
		key: 'volumeSetId',
		get label(): string {
			return t('Lautstärke setzen (falls eigener Datenpunkt)');
		},
		group: 'more',
	},
];

/**
 * The page in original size, drawn from the same messages as the panel.
 *
 * @param props content of the page
 * @param props.page content
 * @param props.selected index of the player
 */
export function MusicPreview(props: { page: MusicPage; selected: number }): React.JSX.Element {
	const { page, selected } = props;
	const [title, progress, transport, row] = musicMessages(page, selected).map(message => message.split('~'));
	const playing = transport[2] === '1';
	const chips = row[2] ? row[2].split('|') : [];
	const box = (x: number, y: number, w: number, h: number, fill: string): React.JSX.Element => (
		<rect
			x={x}
			y={y}
			width={w}
			height={h}
			rx={12}
			fill={fill}
		/>
	);
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			style={{ background: C.bg, fontFamily: 'Manrope, sans-serif' }}
		>
			<PanelHeader
				title={page.title}
				chip={page.favorites ? t('FAVORITEN') : undefined}
			/>
			<text
				x={20}
				y={100}
				fontSize={title[4] === '3' ? 36 : 26}
				fontWeight={800}
				fill={C.text}
			>
				{title[2]}
			</text>
			<text
				x={20}
				y={124}
				fontSize={15}
				fontWeight={700}
				fill={C.muted}
			>
				{title[3]}
			</text>
			<rect
				x={20}
				y={136}
				width={440}
				height={6}
				rx={3}
				fill={C.tileAlt}
			/>
			<rect
				x={20}
				y={136}
				width={(440 * Number(progress[2])) / 100}
				height={6}
				rx={3}
				fill={C.text}
			/>
			<text
				x={20}
				y={162}
				fontSize={12}
				fontWeight={700}
				fill={C.muted}
			>
				{progress[3]}
			</text>
			<text
				x={460}
				y={162}
				fontSize={12}
				fontWeight={700}
				fill={C.muted}
				textAnchor="end"
			>
				{progress[4]}
			</text>
			{box(20, 172, 100, 62, C.tile)}
			<path
				d="M78 191v24l-16-12zM58 191v24"
				fill={C.text}
				stroke={C.text}
				strokeWidth={3}
			/>
			{box(128, 172, 224, 62, C.accent)}
			<path
				d={playing ? 'M230 189h7v28h-7zM243 189h7v28h-7z' : 'M232 189l24 14-24 14z'}
				fill={C.onAccent}
			/>
			{box(360, 172, 100, 62, C.tile)}
			<path
				d="M402 191v24l16-12zM422 191v24"
				fill={C.text}
				stroke={C.text}
				strokeWidth={3}
			/>
			{chips.map((name, i) => (
				<g key={name}>
					{box(20 + i * 84, 252, 78, 44, C.tile)}
					{i === Number(row[3]) && (
						<rect
							x={21 + i * 84}
							y={253}
							width={76}
							height={42}
							rx={11}
							fill="none"
							stroke={C.accent}
							strokeWidth={2}
						/>
					)}
					<text
						x={59 + i * 84}
						y={279}
						fontSize={12}
						fontWeight={800}
						fill={C.text}
						textAnchor="middle"
					>
						{name}
					</text>
				</g>
			))}
			{box(356, 252, 36, 44, C.tile)}
			<path
				d="M367 274h14"
				stroke={C.text}
				strokeWidth={3}
			/>
			<text
				x={408}
				y={282}
				fontSize={18}
				fontWeight={800}
				fill={C.text}
				textAnchor="middle"
			>
				{row[4]}
			</text>
			{box(424, 252, 36, 44, C.tile)}
			<path
				d="M435 274h14M442 267v14"
				stroke={C.text}
				strokeWidth={3}
			/>
		</svg>
	);
}

/**
 * Settings of the music page below its preview.
 *
 * @param props page and change handlers
 */
export default function MusicEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onBack, onPick } = props;
	const players = page.music?.players ?? [];
	const [selected, setSelected] = useState(0);
	const [source, setSource] = useState<'alexa2' | 'spotify' | 'sonos' | 'squeezebox' | 'mpd' | 'custom'>('alexa2');
	const [instance, setInstance] = useState(0);
	const [serial, setSerial] = useState('');
	const [devices, setDevices] = useState<{ serial: string; name: string }[]>([]);
	const [confirm, confirmDialog] = useConfirm();
	const player: MusicPlayerConfig | undefined = players[selected];

	const setPlayers = (next: MusicPlayerConfig[]): void => onPatch({ music: { players: next } });
	const patch = (changes: Partial<MusicPlayerConfig>): void =>
		setPlayers(players.map((entry, i) => (i === selected ? { ...entry, ...changes } : entry)));

	// the Echo devices are in the object tree, nobody has to type their serial numbers
	useEffect(() => {
		let alive = true;
		const base = `alexa2.${instance}.Echo-Devices.*`;
		if (source === 'alexa2') {
			Promise.all([
				props.socket.getForeignObjects(`${base}.Player`, 'channel'),
				props.socket.getForeignObjects(base, 'device'),
			])
				.then(([channels, objects]) => {
					const names: Record<string, string> = {};
					for (const [id, object] of Object.entries(objects ?? {})) {
						const name = (object as { common?: { name?: unknown } } | undefined)?.common?.name;
						names[id] = typeof name === 'string' ? name : '';
					}
					if (alive) {
						setDevices(alexaDevices(Object.keys(channels ?? {}), names));
					}
				})
				.catch(() => alive && setDevices([]));
		}
		return () => {
			alive = false;
		};
	}, [props.socket, source, instance]);

	// the music services of the chosen Echo, as the adapter lists them
	const [services, setServices] = useState<string[]>([]);
	const echo = player ? echoOf(player) : undefined;
	useEffect(() => {
		let alive = true;
		setServices([]);
		if (echo) {
			props.socket
				.getForeignObjects(`${echo}.Music-Provider.*`, 'state')
				.then(found => alive && setServices(Object.keys(found ?? {}).sort()))
				.catch(() => undefined);
		}
		return () => {
			alive = false;
		};
	}, [props.socket, echo]);

	const favorites = player?.favorites ?? [];
	const setFavorites = (next: MusicFavorite[]): void => patch({ favorites: next.length > 0 ? next : undefined });
	const patchFavorite = (index: number, changes: Partial<MusicFavorite>): void =>
		setFavorites(favorites.map((entry, i) => (i === index ? { ...entry, ...changes } : entry)));
	const lenders = props.pages.flatMap(entry =>
		((entry.id === page.id ? page : entry).music?.players ?? [])
			.filter((other, i) => !!other.favorites?.length && !(entry.id === page.id && i === selected))
			.map(other => ({ label: `${entry.name}: ${other.name || '—'}`, favorites: other.favorites! })),
	);

	const addEcho = (found: { serial: string; name: string }): void => {
		setPlayers([...players, alexaPlayer(found.name, instance, found.serial)]);
		setSelected(players.length);
	};
	const isAdded = (found: { serial: string }): boolean =>
		players.some(entry => entry.titleId === alexaPlayer('', instance, found.serial).titleId);

	const add = (): void => {
		const name =
			source === 'spotify'
				? t('Spotify')
				: source === 'mpd'
					? 'MPD'
					: source === 'squeezebox'
						? serial.trim()
						: t('Player %s', players.length + 1);
		const next =
			source === 'alexa2'
				? alexaPlayer(name, instance, serial.trim())
				: source === 'spotify'
					? spotifyPlayer(name, instance)
					: source === 'sonos'
						? sonosPlayer(name, instance, serial)
						: source === 'squeezebox'
							? squeezeboxPlayer(name, instance, serial)
							: source === 'mpd'
								? mpdPlayer(name, instance)
								: { name };
		setPlayers([...players, next]);
		setSelected(players.length);
		setSerial('');
	};

	const samples: Record<string, string | number | boolean> = {
		[player?.titleId ?? '']: t('Songtitel'),
		[player?.artistId ?? '']: t('Interpret'),
		[player?.albumId ?? '']: t('Album'),
		[player?.playingId ?? '']: true,
		[player?.positionId ?? '']: player?.timeUnit === 'ms' ? 84000 : 84,
		[player?.durationId ?? '']: player?.timeUnit === 'ms' ? 221000 : 221,
		[player?.volumeId ?? '']: 35,
	};
	const shown = buildMusicPage(page.name, page.music, id => samples[id] ?? null);

	const idFields = (group: 'show' | 'control' | 'more'): React.JSX.Element[] =>
		ID_FIELDS.filter(field => field.group === group).map(({ key, label }) => (
			<IdField
				key={key}
				label={label}
				value={String(player?.[key] ?? '')}
				onChange={id => patch({ [key]: id })}
				onPick={onPick}
			/>
		));
	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={onBack}
			/>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<MusicPreview
							page={shown}
							selected={Math.min(selected, Math.max(0, players.length - 1))}
						/>
					</PreviewFrame>
					<p className="ns-hint">
						{t(
							'Vorschau des Panels, vergrößert, mit Beispielwerten. Ab zwei Playern gibt es den Knopf ALLE, er steuert alle zusammen.',
						)}
					</p>
				</div>
				<div className="ns-props">
					<h3>
						{t('Player (')}
						{players.length})
					</h3>
					{players.length > 0 && (
						<div className="ns-list">
							{players.map((entry, i) => (
								<button
									key={i}
									type="button"
									className={i === selected ? 'on' : ''}
									onClick={() => setSelected(i)}
								>
									{entry.name || '—'}
								</button>
							))}
						</div>
					)}
					{players.length >= MAX_MUSIC_CHIPS && (
						<p className="ns-warn">{t('⚠ Auf dem Panel passen drei Player und ALLE.')}</p>
					)}
					<div className="ns-fields">
						<label className="ns-field">
							{t('Quelle')}
							<select
								value={source}
								onChange={e => setSource(e.target.value as typeof source)}
							>
								<option value="alexa2">{t('Alexa (alexa2)')}</option>
								<option value="spotify">{t('Spotify (spotify-premium)')}</option>
								<option value="sonos">{t('Sonos (sonos)')}</option>
								<option value="squeezebox">{t('Squeezebox (squeezeboxrpc)')}</option>
								<option value="mpd">{t('MPD (mpd)')}</option>
								<option value="custom">{t('Eigene Datenpunkte')}</option>
							</select>
						</label>
						{source !== 'custom' && (
							<label className="ns-field">
								{t('Instanz')}
								<NumberField
									value={instance}
									min={0}
									integer
									onCommit={value => setInstance(value ?? 0)}
								/>
							</label>
						)}
						{source === 'alexa2' && devices.length === 0 && (
							<label className="ns-field">
								{t('Seriennummer des Echo')}
								<input
									value={serial}
									placeholder="G090..."
									onChange={e => setSerial(e.target.value)}
								/>
								<small>{t('In dieser Instanz wurden keine Geräte gefunden.')}</small>
							</label>
						)}
						{(source === 'sonos' || source === 'squeezebox') && (
							<label className="ns-field">
								{source === 'sonos' ? t('IP des Lautsprechers') : t('Name des Players')}
								<input
									value={serial}
									placeholder={source === 'sonos' ? '192.168.1.55' : t('Wohnzimmer')}
									onChange={e => setSerial(e.target.value)}
								/>
								<small>
									{source === 'sonos'
										? t('Wie im Objektbaum unter sonos.0.root')
										: t('Wie im Objektbaum unter squeezeboxrpc.0.Players')}
								</small>
							</label>
						)}
						{source === 'mpd' && (
							<p className="ns-hint">
								{t(
									'Die Datenpunkte des MPD-Adapters sind vorbelegt, aber nicht an einem echten Gerät geprüft. Bitte unten mit dem Objektbaum vergleichen.',
								)}
							</p>
						)}
						{!(source === 'alexa2' && devices.length > 0) && (
							<div className="ns-field-action">
								<button
									type="button"
									className="ns-btn primary"
									disabled={
										(source === 'alexa2' || source === 'sonos' || source === 'squeezebox') &&
										!serial.trim()
									}
									onClick={add}
								>
									{t('＋ Player')}
								</button>
							</div>
						)}
					</div>
					{source === 'alexa2' && devices.length > 0 && (
						<>
							<h3>{t('Geräte zum Hinzufügen')}</h3>
							<div className="ns-list">
								{devices.map(found => (
									<button
										key={found.serial}
										type="button"
										data-testid={`echo-${found.serial}`}
										disabled={isAdded(found)}
										className={isAdded(found) ? 'on' : ''}
										onClick={() => addEcho(found)}
									>
										{isAdded(found) ? '✓' : '＋'} {found.name}
									</button>
								))}
							</div>
						</>
					)}
					{player && (
						<>
							<div className="ns-props-head">
								<h3>{player.name || '—'}</h3>
								<div className="ns-actions">
									<button
										type="button"
										className="ns-btn danger"
										onClick={() =>
											confirm({
												title: t('Player „%s“ löschen?', player.name || t('ohne Name')),
												text: t('Seine Datenpunkte gehen verloren.'),
												ok: t('Löschen'),
												run: () => {
													setPlayers(players.filter((_, i) => i !== selected));
													setSelected(Math.max(0, selected - 1));
												},
											})
										}
									>
										{t('Player löschen')}
									</button>
								</div>
							</div>
							<div className="ns-fields">
								<TextField
									label={t('Name (Knopf unten)')}
									value={player.name}
									limit={CHIP_LETTERS}
									onChange={name => patch({ name })}
								/>
							</div>
							<h3 className="ns-group">{t('Anzeige')}</h3>
							<div className="ns-fields">{idFields('show')}</div>
							<h3 className="ns-group">{t('Steuerung')}</h3>
							<div className="ns-fields">{idFields('control')}</div>
							<h3 className="ns-group">{t('Favoriten (Sender und Playlists)')}</h3>
							<p className="ns-hint">
								{t(
									'Oben rechts auf der Musik-Seite erscheint dafür ein Knopf. Ein Favorit schreibt seinen Text in den Datenpunkt, bei Alexa z. B. den Sender in TuneIn oder den Namen der Playlist in Spotify-Playlist.',
								)}
							</p>
							{favorites.map((entry, i) => (
								<div
									key={i}
									className="ns-fields"
								>
									<TextField
										label={t('Name am Panel')}
										value={entry.name}
										limit={18}
										onChange={name => patchFavorite(i, { name })}
									/>
									<IdField
										label={t('Datenpunkt')}
										value={entry.id}
										onChange={id => patchFavorite(i, { id })}
										onPick={onPick}
									/>
									<div className="ns-field">
										<TextField
											label={t('Sender oder Playlist')}
											value={entry.value}
											limit={100}
											placeholder="true"
											onChange={value => patchFavorite(i, { value: value || undefined })}
										/>
										<div className="ns-actions">
											<button
												type="button"
												className="ns-btn danger"
												onClick={() => setFavorites(favorites.filter((_, k) => k !== i))}
											>
												{t('Favorit löschen')}
											</button>
										</div>
									</div>
								</div>
							))}
							{favorites.length < MAX_FAVORITES && (
								<div className="ns-chips">
									{services.map(id => (
										<button
											key={id}
											type="button"
											className="ns-btn"
											onClick={() => setFavorites([...favorites, { name: '', id }])}
										>
											＋ {id.slice(id.lastIndexOf('.') + 1)}
										</button>
									))}
									<button
										type="button"
										className="ns-btn"
										onClick={() => setFavorites([...favorites, { name: '' }])}
									>
										{t('＋ Eigener Datenpunkt')}
									</button>
									{favorites.length === 0 &&
										lenders.map(lender => (
											<button
												key={lender.label}
												type="button"
												className="ns-btn"
												onClick={() => setFavorites(copyFavorites(lender.favorites, player))}
											>
												{t('Übernehmen von „%s“', lender.label)}
											</button>
										))}
								</div>
							)}
							<details className="ns-more">
								<summary>{t('Erweitert')}</summary>
								<div className="ns-fields">
									<label className="ns-field">
										{t('Zeit in')}
										<select
											value={player.timeUnit ?? 's'}
											onChange={e => patch({ timeUnit: e.target.value as 's' | 'ms' })}
										>
											<option value="s">{t('Sekunden')}</option>
											<option value="ms">{t('Millisekunden')}</option>
										</select>
										<small>{t('Einheit von Position und Länge.')}</small>
									</label>
									{idFields('more')}
								</div>
							</details>
						</>
					)}
				</div>
			</div>
			{confirmDialog}
		</div>
	);
}
