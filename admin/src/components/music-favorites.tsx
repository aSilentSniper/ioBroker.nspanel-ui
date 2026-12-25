import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	alexaDevices,
	alexaService,
	copyFavorites,
	echoOf,
	type FavoriteKind,
	favoriteKind,
	favoriteSymbol,
	isUsableFavorite,
	MAX_FAVORITES,
	shortDeviceName,
	spotifyDevicesOf,
} from '../../../src/lib/musicpage';
import type { MusicFavorite, MusicPlayerConfig, PageConfig } from '../../../src/lib/pages';
import {
	playUriId,
	readSpotifyValue,
	spotifyDevices,
	spotifyInstance,
	spotifyPlaylists,
	spotifyUri,
	spotifyValue,
	type SpotifyChoice,
	type SpotifyDevice,
	type SpotifyPlaylist,
} from '../../../src/lib/spotify';
import { t } from '../../../src/lib/i18n';
import { symbolGlyph } from '../../../src/lib/symbols';
import IdField from './id-field';
import SymbolPicker from './symbol-picker';
import TextField from './text-field';

/** the kinds in the picker, with line drawings (24 x 24, Lucide style) */
const KINDS: Record<FavoriteKind, { label: string; hint: string; path: string }> = {
	spotify: {
		get label(): string {
			return t('Spotify');
		},
		get hint(): string {
			return t('Playlist und Gerät auswählen');
		},
		path: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
	},
	radio: {
		get label(): string {
			return t('Radio');
		},
		get hint(): string {
			return t('Sender über TuneIn');
		},
		path: 'M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM6 8l11-5M10 14a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 13h4M14 16h4',
	},
	voice: {
		get label(): string {
			return t('Sprachbefehl');
		},
		get hint(): string {
			return t('Ein Satz, wie zu Alexa gesagt');
		},
		path: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
	},
	other: {
		get label(): string {
			return t('Anderes');
		},
		get hint(): string {
			return t('Weitere Alexa-Dienste oder ein eigener Datenpunkt');
		},
		path: 'M4 12h.01M12 12h.01M20 12h.01',
	},
};

function KindSymbol(props: { kind: FavoriteKind }): React.JSX.Element {
	return (
		<svg
			className="ns-fav-symbol"
			width={24}
			height={24}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={KINDS[props.kind].path} />
		</svg>
	);
}

/** letters of a favorite that fit on its button */
const NAME_LETTERS = 18;

interface Props {
	page: PageConfig;
	/** all pages: favorites can be taken over from their players */
	pages: PageConfig[];
	/** index of the player on the page */
	selected: number;
	player: MusicPlayerConfig;
	onChange: (favorites: MusicFavorite[] | undefined) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	socket: Connection;
}

function nameOf(object: unknown): string {
	const name = (object as { common?: { name?: unknown } } | undefined)?.common?.name;
	return typeof name === 'string' ? name : '';
}

/**
 * Playlist and device of a favorite that plays through the spotify-premium adapter.
 *
 * @param props settings of the element
 * @param props.choice what plays where
 * @param props.playlists playlists of the account
 * @param props.devices devices of the account
 * @param props.shuffle random order
 * @param props.onShuffle handler of the order
 * @param props.onChange handler, with the name of a playlist from the list
 */
function SpotifyFields(props: {
	choice: SpotifyChoice;
	playlists: SpotifyPlaylist[];
	devices: SpotifyDevice[];
	shuffle: boolean;
	onShuffle: (shuffle: boolean) => void;
	onChange: (choice: SpotifyChoice, name?: string) => void;
}): React.JSX.Element {
	const { choice, playlists, devices, onChange } = props;
	const known = playlists.some(entry => entry.uri === choice.uri);
	return (
		<>
			{playlists.length > 0 && (
				<label className="ns-field">
					{t('Playlist')}
					<select
						value={known ? choice.uri : ''}
						onChange={e =>
							onChange(
								{ ...choice, uri: e.target.value },
								playlists.find(entry => entry.uri === e.target.value)?.name,
							)
						}
					>
						<option value="">{t('Anderer Link …')}</option>
						{playlists.map(entry => (
							<option
								key={entry.uri}
								value={entry.uri}
							>
								{entry.name}
							</option>
						))}
					</select>
				</label>
			)}
			{!known && (
				<label className="ns-field">
					{t('Link oder URI')}
					<input
						value={choice.uri}
						placeholder="https://open.spotify.com/playlist/…"
						onChange={e =>
							onChange({ ...choice, uri: spotifyUri(e.target.value) ?? e.target.value.trim() })
						}
					/>
					<small>{t('In Spotify unter „Teilen“ den Link kopieren und hier einfügen.')}</small>
					{choice.uri !== '' && !spotifyUri(choice.uri) && (
						<small className="ns-warn">
							⚠ {t('Das ist kein Link zu einer Playlist, einem Album oder einem Titel.')}
						</small>
					)}
				</label>
			)}
			<label className="ns-field">
				{t('Abspielen auf')}
				<select
					value={choice.device}
					onChange={e => onChange({ ...choice, device: e.target.value })}
				>
					<option value="">{t('Zuletzt benutztes Gerät')}</option>
					{choice.device && !devices.some(entry => entry.id === choice.device) && (
						<option value={choice.device}>{t('Unbekanntes Gerät')}</option>
					)}
					{devices.map(entry => (
						<option
							key={entry.id}
							value={entry.id}
							disabled={entry.restricted}
						>
							{entry.restricted ? t('%s (nicht steuerbar)', entry.name) : entry.name}
						</option>
					))}
				</select>
				<small>{t('Fehlt ein Echo? Kurz Spotify darauf abspielen, dann diese Seite neu öffnen.')}</small>
			</label>
			<label className="ns-field">
				{t('Reihenfolge')}
				<select
					value={props.shuffle ? 'random' : 'list'}
					onChange={e => props.onShuffle(e.target.value === 'random')}
				>
					<option value="list">{t('wie in der Playlist')}</option>
					<option value="random">{t('zufällig (Random)')}</option>
				</select>
			</label>
		</>
	);
}

/**
 * Stations and playlists of a player.
 *
 * @param props player and handlers
 */
export default function MusicFavorites(props: Props): React.JSX.Element {
	const { page, player, selected, onPick, socket } = props;
	const [services, setServices] = useState<string[]>([]);
	const [echoName, setEchoName] = useState<string>();
	const [instances, setInstances] = useState<number[]>([]);
	const [devices, setDevices] = useState<SpotifyDevice[]>([]);
	const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
	const [open, setOpen] = useState(-1);
	const [picking, setPicking] = useState(false);
	const echo = echoOf(player);

	// the music services of the Echo, as the adapter lists them, and its name: Spotify uses the same
	useEffect(() => {
		let alive = true;
		setServices([]);
		setEchoName(undefined);
		if (echo) {
			socket
				.getForeignObjects(`${echo}.Music-Provider.*`, 'state')
				.then(found => alive && setServices(Object.keys(found ?? {}).sort()))
				.catch(() => undefined);
			socket
				.getForeignObjects(echo, 'device')
				.then(found => {
					const name = nameOf(found?.[echo]);
					if (alive && name) {
						setEchoName(alexaDevices([`${echo}.Player`], { [echo]: name })[0]?.name);
					}
				})
				.catch(() => undefined);
		}
		return () => {
			alive = false;
		};
	}, [socket, echo]);

	// playlists and devices of the spotify-premium adapter, if there is one
	useEffect(() => {
		let alive = true;
		socket
			.getForeignObjects('spotify-premium.*.player.playUri', 'state')
			.then(async found => {
				const ids = Object.keys(found ?? {}).map(spotifyInstance);
				const list = ids.filter((entry): entry is number => entry !== undefined).sort((a, b) => a - b);
				if (!alive || list.length === 0) {
					return;
				}
				setInstances(list);
				const [channels, states] = await Promise.all([
					socket.getForeignObjects('spotify-premium.*.playlists.*', 'channel'),
					socket.getForeignStates('spotify-premium.*.devices.*'),
				]);
				if (alive) {
					const names = Object.entries(channels ?? {}).map(([id, object]) => [id, nameOf(object)]);
					setPlaylists(spotifyPlaylists(Object.fromEntries(names)));
					setDevices(spotifyDevices(states ?? {}));
				}
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [socket]);

	const favorites = player.favorites ?? [];
	const setFavorites = (next: MusicFavorite[]): void => props.onChange(next.length > 0 ? next : undefined);
	const patchFavorite = (index: number, changes: Partial<MusicFavorite>): void =>
		setFavorites(favorites.map((entry, i) => (i === index ? { ...entry, ...changes } : entry)));
	const add = (favorite: MusicFavorite): void => {
		setFavorites([...favorites, favorite]);
		setOpen(favorites.length);
		setPicking(false);
	};
	const lenders = props.pages.flatMap(entry =>
		((entry.id === page.id ? page : entry).music?.players ?? [])
			.filter((other, i) => !!other.favorites?.length && !(entry.id === page.id && i === selected))
			.map(other => ({ label: `${entry.name}: ${other.name || '—'}`, favorites: other.favorites! })),
	);
	const ownDevices = echo ? spotifyDevicesOf(devices, [echoName, player.name]) : [];
	const addSpotify = (instance: number): void => {
		const device = ownDevices.find(entry => entry.instance === instance && !entry.restricted)?.id ?? '';
		add({ name: '', id: playUriId(instance), value: spotifyValue({ uri: '', device }) });
	};

	const tuneIn = services.find(id => alexaService(id) === 'TuneIn');
	const otherServices = services.filter(id => id !== tuneIn);
	const choices: { key: string; kind: FavoriteKind; label: string; run: () => void }[] = [
		...instances.map(instance => ({
			key: `spotify${instance}`,
			kind: 'spotify' as const,
			label: instances.length > 1 ? `${KINDS.spotify.label} (${instance})` : KINDS.spotify.label,
			run: () => addSpotify(instance),
		})),
		...(tuneIn
			? [
					{
						key: 'radio',
						kind: 'radio' as const,
						label: KINDS.radio.label,
						run: () => add({ name: '', id: tuneIn }),
					},
				]
			: []),
		...(echo
			? [
					{
						key: 'voice',
						kind: 'voice' as const,
						label: KINDS.voice.label,
						run: () => add({ name: '', id: `${echo}.Commands.textCommand` }),
					},
				]
			: []),
		{ key: 'other', kind: 'other', label: KINDS.other.label, run: () => add({ name: '' }) },
	];

	/**
	 * One line about a favorite: what it plays and where.
	 *
	 * @param entry the favorite
	 */
	const summary = (entry: MusicFavorite): string => {
		const kind = favoriteKind(entry.id);
		const choice = kind === 'spotify' ? readSpotifyValue(entry.value) : undefined;
		const device = devices.find(found => found.id === choice?.device)?.name;
		return [
			kind === 'other' ? (alexaService(entry.id) ?? entry.id) : KINDS[kind].label,
			choice ? (playlists.find(list => list.uri === choice.uri)?.name ?? choice.uri) : entry.value,
			device && shortDeviceName(device),
			choice && entry.shuffle && t('zufällig'),
		]
			.filter(Boolean)
			.join(' · ');
	};

	const valueFields = (entry: MusicFavorite, i: number): React.JSX.Element => {
		const kind = favoriteKind(entry.id);
		const instance = spotifyInstance(entry.id);
		const choice = kind === 'spotify' ? readSpotifyValue(entry.value) : undefined;
		if (choice) {
			return (
				<SpotifyFields
					choice={choice}
					playlists={playlists.filter(list => list.instance === instance)}
					devices={devices.filter(device => device.instance === instance)}
					shuffle={!!entry.shuffle}
					onShuffle={shuffle => patchFavorite(i, { shuffle: shuffle || undefined })}
					onChange={(next, name) =>
						patchFavorite(i, {
							value: spotifyValue(next),
							...(name && !entry.name ? { name: name.slice(0, NAME_LETTERS).trim() } : {}),
						})
					}
				/>
			);
		}
		const service = alexaService(entry.id);
		// Alexa searches by name: offer the names of the own playlists
		const names = service === 'Spotify-Playlist' ? [...new Set(playlists.map(list => list.name))] : [];
		const known = names.includes(entry.value ?? '');
		return (
			<>
				{kind === 'other' && otherServices.length > 0 && (
					<label className="ns-field">
						{t('Dienst')}
						<select
							value={entry.id && otherServices.includes(entry.id) ? entry.id : ''}
							onChange={e => patchFavorite(i, { id: e.target.value || undefined })}
						>
							<option value="">{t('Eigener Datenpunkt')}</option>
							{otherServices.map(id => (
								<option
									key={id}
									value={id}
								>
									Alexa: {alexaService(id)}
								</option>
							))}
						</select>
					</label>
				)}
				{(kind === 'spotify' || (kind === 'other' && !service)) && (
					<IdField
						label={t('Datenpunkt')}
						value={entry.id}
						onChange={id => patchFavorite(i, { id })}
						onPick={onPick}
					/>
				)}
				<label className="ns-field">
					{kind === 'voice'
						? t('Satz ohne „Alexa“')
						: kind === 'radio'
							? t('Sender')
							: service
								? t('Name oder Playlist')
								: t('Geschriebener Wert (optional)')}
					{names.length > 0 && (
						<select
							aria-label={t('Playlist')}
							value={known ? entry.value : ''}
							onChange={e => {
								const value = e.target.value;
								patchFavorite(i, {
									value: value || undefined,
									...(value && !entry.name ? { name: value.slice(0, NAME_LETTERS).trim() } : {}),
								});
							}}
						>
							<option value="">{t('Anderer Name …')}</option>
							{names.map(name => (
								<option
									key={name}
									value={name}
								>
									{name}
								</option>
							))}
						</select>
					)}
					{!known && (
						<input
							value={entry.value ?? ''}
							placeholder={
								kind === 'voice' ? t('spiele SWR drei') : service ? t('Name eintippen') : 'true'
							}
							onChange={e => patchFavorite(i, { value: e.target.value || undefined })}
						/>
					)}
					{kind === 'voice' && <small>{t('Zahlen ausschreiben.')}</small>}
					{service && <small>{t('Alexa sucht nach dem Namen.')}</small>}
				</label>
			</>
		);
	};

	return (
		<>
			<div className="ns-props-head ns-group-line">
				<h3>{t('Favoriten')}</h3>
				<span className="ns-hint">
					{favorites.length} / {MAX_FAVORITES}
				</span>
			</div>
			<p className="ns-hint">
				{t('Sender und Playlists. Sie erscheinen auf der Musik-Seite hinter dem Knopf FAVORITEN.')}
			</p>
			{favorites.length > 0 && (
				<div className="ns-favs">
					{favorites.map((entry, i) => (
						<div
							key={i}
							className="ns-fav"
							data-testid={`favorite-${i}`}
						>
							<button
								type="button"
								className="ns-fav-head"
								aria-expanded={open === i}
								onClick={() => setOpen(open === i ? -1 : i)}
							>
								<span
									className="ns-fav-symbol ns-mdi"
									aria-hidden="true"
								>
									{symbolGlyph(favoriteSymbol(entry))}
								</span>
								<span className="ns-fav-text">
									<b>{entry.name || t('Ohne Name')}</b>
									<small>{summary(entry)}</small>
									{!isUsableFavorite(entry) && (
										<small className="ns-warn">
											⚠ {t('Noch nicht vollständig, erscheint nicht am Panel.')}
										</small>
									)}
								</span>
								<span aria-hidden="true">{open === i ? '▾' : '▸'}</span>
							</button>
							{open === i && (
								<div className="ns-fav-body">
									<div className="ns-fields">
										{valueFields(entry, i)}
										<TextField
											label={t('Name am Panel')}
											value={entry.name}
											limit={NAME_LETTERS}
											onChange={name => patchFavorite(i, { name })}
										/>
										<SymbolPicker
											label={t('Symbol')}
											value={entry.symbol}
											none={t('Standard')}
											onChange={symbol => patchFavorite(i, { symbol })}
										/>
									</div>
									<button
										type="button"
										className="ns-btn danger"
										onClick={() => {
											setFavorites(favorites.filter((_, k) => k !== i));
											setOpen(-1);
										}}
									>
										{t('Favorit löschen')}
									</button>
								</div>
							)}
						</div>
					))}
				</div>
			)}
			{favorites.length < MAX_FAVORITES && (
				<div className="ns-chips">
					<button
						type="button"
						className="ns-btn primary"
						aria-expanded={choices.length > 1 ? picking : undefined}
						onClick={() => (choices.length > 1 ? setPicking(!picking) : choices[0].run())}
					>
						{t('＋ Favorit')}
					</button>
					{favorites.length === 0 &&
						lenders.map(lender => (
							<button
								key={lender.label}
								type="button"
								className="ns-btn"
								onClick={() => setFavorites(copyFavorites(lender.favorites, player, ownDevices))}
							>
								{t('Übernehmen von „%s“', lender.label)}
							</button>
						))}
				</div>
			)}
			{picking && favorites.length < MAX_FAVORITES && (
				<div className="ns-fav-kinds">
					{choices.map(choice => (
						<button
							key={choice.key}
							type="button"
							data-testid={`kind-${choice.key}`}
							onClick={choice.run}
						>
							<KindSymbol kind={choice.kind} />
							<b>{choice.label}</b>
							<small>{KINDS[choice.kind].hint}</small>
						</button>
					))}
				</div>
			)}
		</>
	);
}
