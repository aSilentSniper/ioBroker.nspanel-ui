/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Music page after the design, without the cover: title, progress, transport, players and volume.
import { AREA, Canvas, type DrawnPage, type Theme } from './draw';
import type { MusicConfig, MusicFavorite, MusicPlayerConfig } from './pages';
import { clean, BACK_TAP_WIDTH } from './protocol';
import { buttonValue, type StateValue, type Write } from './roompage';
import { t } from './i18n';

/** design coordinates inside the safe area x 20..460, y 64..304 */
const LEFT = 20;
const TRANSPORT = { top: 172, height: 62, prev: [20, 100], play: [128, 224], next: [360, 100] } as const;
const CHIP = { top: 252, height: 44, step: 84, width: 78 };
/** where the volume buttons hit: wider than the drawn 36 pixels, at least 44 for a finger */
const VOLUME = { down: [352, 50], up: [410, 50] } as const;
const HEADER_BOTTOM = 60;
/** the button for the favorites in the header hits from here to the right edge */
const FAVORITES_LEFT = 324;
/** two columns of four on the panel */
export const MAX_FAVORITES = 8;
const FAVORITE = { step: 60, height: 54, width: 216, gap: 8 } as const;
const BACK_WIDTH = BACK_TAP_WIDTH;
const VOLUME_STEP = 5;
/** chips in the bottom row: the players and ALLE */
export const MAX_MUSIC_CHIPS = 4;
/** letters of a player name on its chip, the rest is cut off */
export const CHIP_LETTERS = 8;
/** fonts of the panel for the title: long ones get the smaller one to stay readable */
const FONT_TITLE_LARGE = 3;
const FONT_TITLE_SMALL = 1;
const TITLE_LARGE_LETTERS = 22;

export type MusicCommand = 'toggle' | 'next' | 'prev' | 'louder' | 'quieter';
export type MusicTap =
	| { kind: 'back' }
	| { kind: 'favorites' }
	| { kind: 'select'; player: number }
	| { kind: 'command'; command: MusicCommand };

export interface MusicPlayerView {
	name: string;
	title: string;
	/** artist and album */
	sub: string;
	playing: boolean;
	percent: number;
	position: string;
	duration: string;
	volume: string;
}

export interface MusicPage {
	title: string;
	players: MusicPlayerView[];
	/** at least one player has stations or playlists */
	favorites?: boolean;
}

type Getter = (id: string) => StateValue;

function text(value: StateValue): string {
	return value === null || value === undefined ? '' : String(value);
}

function number(value: StateValue): number | undefined {
	const parsed = typeof value === 'string' ? Number(value) : value;
	return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Time as minutes and seconds.
 *
 * @param seconds time in seconds
 */
export function clock(seconds: number | undefined): string {
	if (seconds === undefined || seconds < 0) {
		return '';
	}
	const whole = Math.floor(seconds);
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function isPlaying(player: MusicPlayerConfig, get: Getter): boolean {
	const value = player.playingId ? (get(player.playingId) ?? null) : null;
	return player.playingValue === undefined ? value === true : String(value) === player.playingValue;
}

function viewOf(player: MusicPlayerConfig, get: Getter): MusicPlayerView {
	const value = (id: string | undefined): StateValue => (id ? (get(id) ?? null) : null);
	const scale = player.timeUnit === 'ms' ? 1000 : 1;
	const position = number(value(player.positionId));
	const duration = number(value(player.durationId));
	const seconds = (time: number | undefined): number | undefined => (time === undefined ? undefined : time / scale);
	const volume = number(value(player.volumeId));
	return {
		name: player.name,
		title: text(value(player.titleId)) || t('Keine Wiedergabe'),
		sub: [text(value(player.artistId)), text(value(player.albumId))].filter(part => part !== '').join(' · '),
		playing: isPlaying(player, get),
		percent:
			duration && position !== undefined
				? Math.min(100, Math.max(0, Math.round((position / duration) * 100)))
				: 0,
		position: clock(seconds(position)),
		duration: clock(seconds(duration)),
		volume: volume === undefined ? '--' : String(Math.round(volume)),
	};
}

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function musicIds(config: MusicConfig | undefined): string[] {
	return (config?.players ?? []).flatMap(player =>
		[
			player.titleId,
			player.artistId,
			player.albumId,
			player.playingId,
			player.positionId,
			player.durationId,
			player.volumeId,
		].filter((id): id is string => !!id),
	);
}

/**
 * Content of the page.
 *
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function buildMusicPage(title: string, config: MusicConfig | undefined, get: Getter): MusicPage {
	const players = config?.players ?? [];
	return {
		title,
		players: players.map(player => viewOf(player, get)),
		...(players.some(player => usable(player).length > 0) ? { favorites: true } : {}),
	};
}

function usable(player: MusicPlayerConfig): MusicFavorite[] {
	return (player.favorites ?? []).filter(entry => !!entry.id && !!entry.name).slice(0, MAX_FAVORITES);
}

/**
 * Stations and playlists of the chosen player. With all players chosen, a favorite starts on every player that
 * has one with the same name.
 *
 * @param config settings of the page
 * @param selected index of the player, behind the last one all of them
 * @param get current value of a datapoint
 */
export function musicFavorites(
	config: MusicConfig | undefined,
	selected: number,
	get: Getter,
): { name: string; writes: Write[] }[] {
	const players = config?.players ?? [];
	const targets = players[selected] ? [players[selected]] : players;
	const lists = targets.map(usable);
	return (lists.find(list => list.length > 0) ?? []).map(({ name }) => ({
		name,
		writes: lists.flatMap(list =>
			list
				.filter(entry => entry.name === name)
				.slice(0, 1)
				.map(entry => ({ id: entry.id!, value: buttonValue(entry.value, get(entry.id!)) })),
		),
	}));
}

/**
 * The page with the favorites of a player.
 *
 * @param theme colors of the panel
 * @param title name of the player or of the page
 * @param names names of the favorites
 */
export function buildFavorites(theme: Theme, title: string, names: string[]): DrawnPage {
	const canvas = new Canvas(theme);
	if (names.length === 0) {
		canvas.text(AREA.left, 160, AREA.width, 30, t('Für diesen Player gibt es keine Favoriten.'), {
			color: theme.muted,
			bg: theme.bg,
			align: 1,
		});
	}
	names.forEach((name, i) => {
		canvas.part();
		canvas.button(
			AREA.left + (i % 2) * (FAVORITE.width + FAVORITE.gap),
			AREA.top + Math.floor(i / 2) * FAVORITE.step,
			FAVORITE.width,
			FAVORITE.height,
			name,
			`favorite:${i}`,
		);
	});
	return canvas.build(title.toUpperCase());
}

const ECHO = /^alexa2\.\d+\.Echo-Devices\.[^.]+\./;

/**
 * The device a player of the alexa2 adapter belongs to, e.g. "alexa2.0.Echo-Devices.G090".
 *
 * @param player the player
 */
export function echoOf(player: MusicPlayerConfig): string | undefined {
	const id = [player.titleId, player.playId, player.playingId, player.volumeId].find(entry => ECHO.test(entry ?? ''));
	return id ? ECHO.exec(id)![0].slice(0, -1) : undefined;
}

/**
 * Favorites of another player for this one. Datapoints of an Echo are moved to the other Echo.
 *
 * @param favorites favorites to take over
 * @param to player that gets them
 */
export function copyFavorites(favorites: MusicFavorite[], to: MusicPlayerConfig): MusicFavorite[] {
	const echo = echoOf(to);
	return favorites.map(entry => ({
		...entry,
		...(entry.id && echo ? { id: entry.id.replace(ECHO, `${echo}.`) } : {}),
	}));
}

/**
 * with several players there is a chip for all of them after the last one
 *
 * @param page
 * @param page.players
 */
function hasAll(page: { players: unknown[] }): boolean {
	return page.players.length > 1;
}

function shown(page: MusicPage, selected: number): MusicPlayerView | undefined {
	const player = page.players[selected];
	return player ?? page.players.find(entry => entry.playing) ?? page.players[0];
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function musicStatus(config: MusicConfig | undefined, get: Getter): { status: string; attention: boolean } {
	const playing = buildMusicPage('', config, get).players.find(player => player.playing);
	return { status: playing ? playing.title : t('Pause'), attention: false };
}

/**
 * Header of the page, it clears the screen.
 *
 * @param page content of the page
 */
export function musicHeaderMessage(page: MusicPage): string {
	return `rm~hdr~${clean(page.title)}~${page.favorites ? t('FAVORITEN') : ''}`;
}

/**
 * Everything below the header, always the same four messages.
 *
 * @param page content of the page
 * @param selected index of the player, behind the last one all of them
 */
export function musicMessages(page: MusicPage, selected: number): string[] {
	const player = shown(page, selected);
	const names = page.players.slice(0, hasAll(page) ? MAX_MUSIC_CHIPS - 1 : MAX_MUSIC_CHIPS).map(entry => entry.name);
	const chips = [...names, ...(hasAll(page) ? [t('Alle')] : [])]
		.map(name => clean(name.toUpperCase().slice(0, CHIP_LETTERS)))
		.join('|');
	const title = clean(player?.title ?? t('Keine Wiedergabe'));
	return [
		`mu~t~${title}~${clean(player?.sub ?? '')}~${title.length > TITLE_LARGE_LETTERS ? FONT_TITLE_SMALL : FONT_TITLE_LARGE}`,
		`mu~p~${player?.percent ?? 0}~${player?.position ?? ''}~${player?.duration ?? ''}`,
		`mu~b~${player?.playing ? 1 : 0}`,
		`mu~s~${chips}~${selected}~${player?.volume ?? '--'}`,
	];
}

function inside(x: number, [left, width]: readonly [number, number]): boolean {
	return x >= left && x < left + width;
}

/**
 * What a tap hits.
 *
 * @param page content of the page
 * @param x design x
 * @param y design y
 */
export function musicTapAt(page: MusicPage, x: number, y: number): MusicTap | undefined {
	if (y < HEADER_BOTTOM) {
		if (page.favorites && x >= FAVORITES_LEFT) {
			return { kind: 'favorites' };
		}
		return x < BACK_WIDTH ? { kind: 'back' } : undefined;
	}
	if (y >= TRANSPORT.top && y < TRANSPORT.top + TRANSPORT.height) {
		if (inside(x, TRANSPORT.prev)) {
			return { kind: 'command', command: 'prev' };
		}
		if (inside(x, TRANSPORT.play)) {
			return { kind: 'command', command: 'toggle' };
		}
		return inside(x, TRANSPORT.next) ? { kind: 'command', command: 'next' } : undefined;
	}
	if (y < CHIP.top || y >= CHIP.top + CHIP.height) {
		return undefined;
	}
	if (inside(x, VOLUME.down)) {
		return { kind: 'command', command: 'quieter' };
	}
	if (inside(x, VOLUME.up)) {
		return { kind: 'command', command: 'louder' };
	}
	const chips = Math.min(MAX_MUSIC_CHIPS, page.players.length + (hasAll(page) ? 1 : 0));
	for (let chip = 0; chip < chips; chip++) {
		if (inside(x, [LEFT + chip * CHIP.step, CHIP.width])) {
			return { kind: 'select', player: chip === chips - 1 && hasAll(page) ? page.players.length : chip };
		}
	}
	return undefined;
}

function writesOf(
	player: MusicPlayerConfig,
	command: MusicCommand,
	get: Getter,
): { id: string; value: string | number | boolean }[] {
	if (command === 'next' || command === 'prev') {
		const id = command === 'next' ? player.nextId : player.prevId;
		return id ? [{ id, value: true }] : [];
	}
	if (command === 'toggle') {
		const playing = isPlaying(player, get);
		const button = playing ? player.pauseId : player.playId;
		if (button) {
			return [{ id: button, value: true }];
		}
		if (player.playingId && player.playValue !== undefined) {
			return [{ id: player.playingId, value: playing ? (player.pauseValue ?? 0) : player.playValue }];
		}
		return player.playingId ? [{ id: player.playingId, value: !playing }] : [];
	}
	const id = player.volumeSetId || player.volumeId;
	const current = player.volumeId ? number(get(player.volumeId)) : undefined;
	if (!id || current === undefined) {
		return [];
	}
	const next = current + (command === 'louder' ? VOLUME_STEP : -VOLUME_STEP);
	return [{ id, value: Math.min(100, Math.max(0, next)) }];
}

/**
 * Datapoints a command writes.
 *
 * @param config settings of the page
 * @param selected index of the player, behind the last one all of them
 * @param command what to do
 * @param get current value of a datapoint
 */
export function musicWrites(
	config: MusicConfig | undefined,
	selected: number,
	command: MusicCommand,
	get: Getter,
): { id: string; value: string | number | boolean }[] {
	const players = config?.players ?? [];
	const targets = players[selected] ? [players[selected]] : players;
	return targets.flatMap(player => writesOf(player, command, get));
}

/**
 * Short name for the button: "Christians Echo Dot Küche" becomes "Küche".
 *
 * @param name name of the device
 */
export function shortDeviceName(name: string): string {
	const short = name
		.replace(/^.*?\b(?:Echo(?: Dot| Show| Studio| Spot| Pop| Plus)?|Fire TV(?: Stick| Cube)?)\s*/i, '')
		.trim();
	return short || name;
}

/**
 * Devices of the alexa2 adapter that can play: only those have a Player channel.
 *
 * @param players ids of the Player channels
 * @param names name of a device by its id
 * @returns serial number and short name of each device
 */
export function alexaDevices(players: string[], names: Record<string, string>): { serial: string; name: string }[] {
	return players.flatMap(id => {
		const match = /^(.*\.Echo-Devices\.([^.]+))\.Player$/.exec(id);
		return match ? [{ serial: match[2], name: shortDeviceName(names[match[1]] || match[2]) }] : [];
	});
}

/**
 * Settings of an Echo device from the alexa2 adapter.
 *
 * @param name name of the player
 * @param instance adapter instance
 * @param serial serial number of the device
 */
export function alexaPlayer(name: string, instance: number, serial: string): MusicPlayerConfig {
	const base = `alexa2.${instance}.Echo-Devices.${serial}.Player`;
	return {
		name,
		titleId: `${base}.currentTitle`,
		artistId: `${base}.currentArtist`,
		albumId: `${base}.currentAlbum`,
		playingId: `${base}.currentState`,
		positionId: `${base}.mediaProgress`,
		durationId: `${base}.mediaLength`,
		timeUnit: 's',
		volumeId: `${base}.volume`,
		playId: `${base}.controlPlay`,
		pauseId: `${base}.controlPause`,
		nextId: `${base}.controlNext`,
		prevId: `${base}.controlPrevious`,
	};
}

/**
 * Settings of a speaker of the sonos adapter.
 *
 * @param name name of the player
 * @param instance adapter instance
 * @param ip address of the speaker, with dots or underscores
 */
export function sonosPlayer(name: string, instance: number, ip: string): MusicPlayerConfig {
	const base = `sonos.${instance}.root.${ip.trim().replace(/\./g, '_')}`;
	return {
		name,
		titleId: `${base}.current_title`,
		artistId: `${base}.current_artist`,
		albumId: `${base}.current_album`,
		playingId: `${base}.state_simple`,
		positionId: `${base}.current_elapsed`,
		durationId: `${base}.current_duration`,
		timeUnit: 's',
		volumeId: `${base}.volume`,
		nextId: `${base}.next`,
		prevId: `${base}.prev`,
	};
}

/**
 * Settings of a player of the squeezeboxrpc adapter (Logitech Media Server).
 *
 * @param name name of the player
 * @param instance adapter instance
 * @param player name of the player in the object tree
 */
export function squeezeboxPlayer(name: string, instance: number, player: string): MusicPlayerConfig {
	const base = `squeezeboxrpc.${instance}.Players.${player.trim()}`;
	return {
		name,
		titleId: `${base}.Title`,
		artistId: `${base}.Artist`,
		albumId: `${base}.Album`,
		playingId: `${base}.state`,
		playingValue: '1',
		playValue: 1,
		pauseValue: 0,
		positionId: `${base}.Time`,
		durationId: `${base}.Duration`,
		timeUnit: 's',
		volumeId: `${base}.Volume`,
		nextId: `${base}.btnForward`,
		prevId: `${base}.btnRewind`,
	};
}

/**
 * Settings of the mpd adapter.
 *
 * @param name name of the player
 * @param instance adapter instance
 */
export function mpdPlayer(name: string, instance: number): MusicPlayerConfig {
	const base = `mpd.${instance}`;
	return {
		name,
		titleId: `${base}.title`,
		artistId: `${base}.artist`,
		albumId: `${base}.album`,
		playingId: `${base}.state`,
		playingValue: 'play',
		positionId: `${base}.elapsed`,
		durationId: `${base}.duration`,
		timeUnit: 's',
		volumeId: `${base}.volume`,
		playId: `${base}.play`,
		pauseId: `${base}.pause`,
		nextId: `${base}.next`,
		prevId: `${base}.previous`,
	};
}

/**
 * Settings of the spotify-premium adapter.
 *
 * @param name name of the player
 * @param instance adapter instance
 */
export function spotifyPlayer(name: string, instance: number): MusicPlayerConfig {
	const base = `spotify-premium.${instance}.player`;
	return {
		name,
		titleId: `${base}.trackName`,
		artistId: `${base}.artistName`,
		albumId: `${base}.album`,
		playingId: `${base}.isPlaying`,
		positionId: `${base}.progressMs`,
		durationId: `${base}.durationMs`,
		timeUnit: 'ms',
		volumeId: `${base}.device.volume`,
		volumeSetId: `${base}.volume`,
		playId: `${base}.play`,
		pauseId: `${base}.pause`,
		nextId: `${base}.skipPlus`,
		prevId: `${base}.skipMinus`,
	};
}
