/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Favorites that start a playlist through the spotify-premium adapter, on a chosen device.
import type { MusicFavorite } from './pages';
import type { StateValue } from './roompage';

const PLAY_URI = /^spotify-premium\.(\d+)\.player\.playUri$/;
const KINDS = 'playlist|album|artist|show|track|episode';
/** these are no lists: Spotify wants them in "uris" instead of "context_uri" */
const SINGLE = /^spotify:(track|episode):/;

export interface SpotifyDevice {
	instance: number;
	/** id at Spotify */
	id: string;
	name: string;
	/** Spotify does not let the adapter control it */
	restricted: boolean;
}

export interface SpotifyPlaylist {
	instance: number;
	uri: string;
	name: string;
}

/** what a favorite plays and where, an empty device is the one used last */
export interface SpotifyChoice {
	uri: string;
	device: string;
}

export function playUriId(instance: number): string {
	return `spotify-premium.${instance}.player.playUri`;
}

/**
 * Adapter instance of a favorite that plays through Spotify.
 *
 * @param id datapoint of the favorite
 */
export function spotifyInstance(id: string | undefined): number | undefined {
	const match = PLAY_URI.exec(id ?? '');
	return match ? Number(match[1]) : undefined;
}

/**
 * Spotify URI of a link from "Share", or of a URI.
 *
 * @param text link or URI
 */
export function spotifyUri(text: string): string | undefined {
	const trimmed = text.trim();
	const match =
		new RegExp(`^spotify:(${KINDS}):([A-Za-z0-9]+)$`).exec(trimmed) ??
		new RegExp(
			`^(?:https?://)?open\\.spotify\\.com/(?:intl-[a-z-]+/)?(${KINDS})/([A-Za-z0-9]+)/?(?:[?#].*)?$`,
			'i',
		).exec(trimmed);
	return match ? `spotify:${match[1].toLowerCase()}:${match[2]}` : undefined;
}

/**
 * Reads the value of a favorite.
 *
 * @param value text for the datapoint playUri
 * @returns undefined when it was written by hand and says more than a list and a device
 */
export function readSpotifyValue(value: string | undefined): SpotifyChoice | undefined {
	if (!value?.trim().startsWith('{')) {
		return { uri: value ?? '', device: '' };
	}
	try {
		const { device_id: device = '', context_uri: context, uris, ...rest } = JSON.parse(value);
		const uri =
			context ?? (Array.isArray(uris) && uris.length === 1 ? uris[0] : uris === undefined ? '' : undefined);
		return typeof device === 'string' && typeof uri === 'string' && Object.keys(rest).length === 0
			? { uri, device }
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * Value of a favorite for the datapoint playUri.
 *
 * @param choice what to play and where
 */
export function spotifyValue(choice: SpotifyChoice): string | undefined {
	const { uri, device } = choice;
	if (!device) {
		return uri || undefined;
	}
	return JSON.stringify({
		device_id: device,
		...(uri ? (SINGLE.test(uri) ? { uris: [uri] } : { context_uri: uri }) : {}),
	});
}

/**
 * Devices from the object tree.
 *
 * @param states values below spotify-premium.*.devices
 */
export function spotifyDevices(states: Record<string, { val?: StateValue } | null | undefined>): SpotifyDevice[] {
	return Object.entries(states)
		.flatMap(([key, state]) => {
			const match = /^(spotify-premium\.(\d+)\.devices\.[^.]+)\.id$/.exec(key);
			if (!match || !state?.val) {
				return [];
			}
			const id = String(state.val);
			return [
				{
					instance: Number(match[2]),
					id,
					name: String(states[`${match[1]}.name`]?.val || id),
					restricted: states[`${match[1]}.isRestricted`]?.val === true,
				},
			];
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Playlists from the object tree, their channels are called "<owner>-<playlist>".
 *
 * @param names name of each channel below spotify-premium.*.playlists by its id
 */
export function spotifyPlaylists(names: Record<string, string>): SpotifyPlaylist[] {
	return Object.entries(names)
		.flatMap(([key, name]) => {
			const match = /^spotify-premium\.(\d+)\.playlists\.[^.]*-([A-Za-z0-9]+)$/.exec(key);
			return match
				? [{ instance: Number(match[1]), uri: `spotify:playlist:${match[2]}`, name: name || match[2] }]
				: [];
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Moves a Spotify favorite to another device. Without one it plays on the device used last, never on the old one.
 *
 * @param favorite the favorite
 * @param devices the target, one entry for each adapter instance that knows it
 */
export function moveSpotifyFavorite(favorite: MusicFavorite, devices: SpotifyDevice[]): MusicFavorite {
	const instance = spotifyInstance(favorite.id);
	if (instance === undefined || !favorite.value?.trim().startsWith('{')) {
		return favorite;
	}
	const device = devices.find(entry => entry.instance === instance && !entry.restricted)?.id;
	try {
		const { device_id: _old, ...rest } = JSON.parse(favorite.value);
		return { ...favorite, value: JSON.stringify({ ...(device ? { device_id: device } : {}), ...rest }) };
	} catch {
		return favorite;
	}
}

/** message "play" of the spotify-premium adapter */
export interface SpotifyPlay {
	uri: string;
	device?: string;
	/** track to begin with, 0-based */
	offset?: number;
}

/**
 * What starts a favorite. In random order it begins anywhere in the list, not always with the first track.
 *
 * @param value value of the favorite
 * @param shuffle play in random order
 * @param count number of tracks, unknown or 0 starts at the beginning
 * @param random number from 0 to below 1
 * @returns undefined when the value was written by hand and says more than a list and a device
 */
export function spotifyPlay(value: string, shuffle: boolean, count: number, random: number): SpotifyPlay | undefined {
	const choice = readSpotifyValue(value);
	const uri = choice && spotifyUri(choice.uri);
	if (!choice || !uri) {
		return undefined;
	}
	return {
		uri,
		...(choice.device ? { device: choice.device } : {}),
		...(shuffle && count > 1 && !SINGLE.test(uri) ? { offset: Math.floor(random * count) } : {}),
	};
}
