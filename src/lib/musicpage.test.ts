import { expect } from 'chai';
import type { MusicConfig } from './pages';
import { drawnTapAt, themeOf } from './draw';
import {
	alexaDevices,
	alexaPlayer,
	buildMusicPage,
	buildFavorites,
	copyFavorites,
	musicFavorites,
	clock,
	musicHeaderMessage,
	musicIds,
	musicMessages,
	musicStatus,
	musicTapAt,
	musicWrites,
	shortDeviceName,
	spotifyPlayer,
} from './musicpage';

const ALEXA = alexaPlayer('Wohnzimmer', 0, 'G090');
const SPOTIFY = spotifyPlayer('Spotify', 0);
const CONFIG: MusicConfig = { players: [ALEXA, SPOTIFY] };
const VALUES: Record<string, string | number | boolean> = {
	[ALEXA.titleId ?? '']: 'I Kissed a Girl',
	[ALEXA.artistId ?? '']: 'Katy Perry',
	[ALEXA.albumId ?? '']: 'One of the Boys',
	[ALEXA.playingId ?? '']: true,
	[ALEXA.positionId ?? '']: 84,
	[ALEXA.durationId ?? '']: 221,
	[ALEXA.volumeId ?? '']: 35,
	[SPOTIFY.positionId ?? '']: 84000,
	[SPOTIFY.durationId ?? '']: 221000,
	[SPOTIFY.volumeId ?? '']: 50,
};
const get = (id: string): string | number | boolean | null => VALUES[id] ?? null;
const page = buildMusicPage('MUSIK', CONFIG, get);

describe('music page', () => {
	it('writes times as minutes and seconds', () => {
		expect(clock(84)).to.equal('1:24');
		expect(clock(5)).to.equal('0:05');
		expect(clock(undefined)).to.equal('');
	});

	it('reads a player', () => {
		expect(page.players[0]).to.deep.include({
			title: 'I Kissed a Girl',
			sub: 'Katy Perry · One of the Boys',
			playing: true,
			percent: 38,
			position: '1:24',
			duration: '3:41',
			volume: '35',
		});
	});

	it('counts in milliseconds when the player does', () => {
		expect(page.players[1]).to.include({ position: '1:24', duration: '3:41', percent: 38 });
	});

	it('has an answer without music', () => {
		const empty = buildMusicPage('M', { players: [{ name: 'A' }] }, () => null);
		expect(empty.players[0]).to.include({
			title: 'Keine Wiedergabe',
			sub: '',
			playing: false,
			percent: 0,
			volume: '--',
		});
		expect(
			musicMessages(
				buildMusicPage('M', {}, () => null),
				0,
			)[0],
		).to.equal('mu~t~Keine Wiedergabe~~3');
	});

	it('builds the messages', () => {
		expect(musicHeaderMessage(page)).to.equal('rm~hdr~MUSIK~');
		expect(musicMessages(page, 0)).to.deep.equal([
			'mu~t~I Kissed a Girl~Katy Perry · One of the Boys~3',
			'mu~p~38~1:24~3:41',
			'mu~b~1',
			'mu~s~WOHNZIMM|SPOTIFY|ALLE~0~35',
		]);
	});

	it('takes the smaller font for long titles', () => {
		const long = buildMusicPage('M', { players: [{ name: 'A', titleId: 't' }] }, () => 'x'.repeat(23));
		expect(musicMessages(long, 0)[0].endsWith('~1')).to.equal(true);
	});

	it('shows the playing one with all players selected', () => {
		expect(musicMessages(page, 2)[0]).to.contain('I Kissed a Girl');
		expect(musicMessages(page, 2)[3]).to.equal('mu~s~WOHNZIMM|SPOTIFY|ALLE~2~35');
	});

	it('has no chip for all with one player', () => {
		const one = buildMusicPage('M', { players: [ALEXA] }, get);
		expect(musicMessages(one, 0)[3]).to.equal('mu~s~WOHNZIMM~0~35');
		expect(musicTapAt(one, 130, 270)).to.equal(undefined);
	});

	it('knows what a tap hits', () => {
		expect(musicTapAt(page, 30, 30)).to.deep.equal({ kind: 'back' });
		expect(musicTapAt(page, 60, 200)).to.deep.equal({ kind: 'command', command: 'prev' });
		expect(musicTapAt(page, 240, 200)).to.deep.equal({ kind: 'command', command: 'toggle' });
		expect(musicTapAt(page, 400, 200)).to.deep.equal({ kind: 'command', command: 'next' });
		expect(musicTapAt(page, 30, 270)).to.deep.equal({ kind: 'select', player: 0 });
		expect(musicTapAt(page, 130, 270)).to.deep.equal({ kind: 'select', player: 1 });
		expect(musicTapAt(page, 210, 270)).to.deep.equal({ kind: 'select', player: 2 });
		expect(musicTapAt(page, 370, 270)).to.deep.equal({ kind: 'command', command: 'quieter' });
		expect(musicTapAt(page, 440, 270)).to.deep.equal({ kind: 'command', command: 'louder' });
		// the volume buttons are drawn 36 wide but hit 50 wide
		expect(musicTapAt(page, 353, 270)).to.deep.equal({ kind: 'command', command: 'quieter' });
		expect(musicTapAt(page, 459, 270)).to.deep.equal({ kind: 'command', command: 'louder' });
		expect(musicTapAt(page, 200, 120)).to.equal(undefined);
	});

	it('uses the buttons of the player for play and pause', () => {
		expect(musicWrites(CONFIG, 0, 'toggle', get)).to.deep.equal([{ id: ALEXA.pauseId, value: true }]);
		expect(musicWrites(CONFIG, 0, 'toggle', () => false)).to.deep.equal([{ id: ALEXA.playId, value: true }]);
		expect(musicWrites(CONFIG, 1, 'next', get)).to.deep.equal([{ id: SPOTIFY.nextId, value: true }]);
		expect(musicWrites(CONFIG, 1, 'prev', get)).to.deep.equal([{ id: SPOTIFY.prevId, value: true }]);
	});

	it('toggles the state without buttons', () => {
		const config: MusicConfig = { players: [{ name: 'A', playingId: 'p' }] };
		expect(musicWrites(config, 0, 'toggle', () => true)).to.deep.equal([{ id: 'p', value: false }]);
	});

	it('changes the volume in steps and within its limits', () => {
		expect(musicWrites(CONFIG, 0, 'louder', get)).to.deep.equal([{ id: ALEXA.volumeId, value: 40 }]);
		expect(musicWrites(CONFIG, 1, 'quieter', get)).to.deep.equal([{ id: SPOTIFY.volumeSetId, value: 45 }]);
		expect(musicWrites(CONFIG, 0, 'louder', () => 98)).to.deep.equal([{ id: ALEXA.volumeId, value: 100 }]);
		expect(musicWrites(CONFIG, 0, 'quieter', () => null)).to.deep.equal([]);
	});

	it('commands all players with all selected', () => {
		expect(musicWrites(CONFIG, 2, 'next', get).map(write => write.id)).to.deep.equal([
			ALEXA.nextId,
			SPOTIFY.nextId,
		]);
	});

	it('shortens the names of devices', () => {
		expect(shortDeviceName('Christians Echo Dot Küche')).to.equal('Küche');
		expect(shortDeviceName("Christian's Echo Dot Büro")).to.equal('Büro');
		expect(shortDeviceName('Christians Echo Show')).to.equal('Christians Echo Show');
		expect(shortDeviceName('Überall')).to.equal('Überall');
	});

	it('finds the devices that can play', () => {
		const devices = alexaDevices(
			[
				'alexa2.0.Echo-Devices.G090.Player',
				'alexa2.0.Echo-Devices.G091.Player',
				'alexa2.0.Echo-Devices.G091.Player.extra',
			],
			{ 'alexa2.0.Echo-Devices.G090': 'Christians Echo Dot Küche' },
		);
		expect(devices).to.deep.equal([
			{ serial: 'G090', name: 'Küche' },
			{ serial: 'G091', name: 'G091' },
		]);
	});

	it('knows the datapoints of the adapters', () => {
		expect(ALEXA.titleId).to.equal('alexa2.0.Echo-Devices.G090.Player.currentTitle');
		expect(ALEXA.pauseId).to.equal('alexa2.0.Echo-Devices.G090.Player.controlPause');
		expect(SPOTIFY.titleId).to.equal('spotify-premium.0.player.trackName');
		expect(SPOTIFY.volumeId).to.equal('spotify-premium.0.player.device.volume');
		expect(SPOTIFY.volumeSetId).to.equal('spotify-premium.0.player.volume');
		expect(SPOTIFY.timeUnit).to.equal('ms');
	});

	it('lists the datapoints and says what plays', () => {
		expect(musicIds({ players: [{ name: 'A', titleId: 't', volumeId: 'v' }] })).to.deep.equal(['t', 'v']);
		expect(musicStatus(CONFIG, get).status).to.equal('I Kissed a Girl');
		expect(musicStatus(CONFIG, () => false).status).to.equal('Pause');
	});

	it('starts stations and playlists, on all players the one with the same name', () => {
		const base = (serial: string): string => `alexa2.0.Echo-Devices.${serial}`;
		const kitchen = {
			...alexaPlayer('Küche', 0, 'G1'),
			favorites: [
				{ name: 'BOB', id: `${base('G1')}.Music-Provider.TuneIn`, value: 'Radio Bob' },
				{ name: 'METAL', id: `${base('G1')}.Music-Provider.Spotify-Playlist`, value: 'Metal Christmas' },
				{ name: 'ohne Datenpunkt' },
			],
		};
		const office = alexaPlayer('Büro', 0, 'G2');
		const both = { players: [kitchen, { ...office, favorites: copyFavorites(kitchen.favorites, office) }] };
		expect(musicFavorites(both, 1, () => null)).to.deep.equal([
			{ name: 'BOB', writes: [{ id: `${base('G2')}.Music-Provider.TuneIn`, value: 'Radio Bob' }] },
			{
				name: 'METAL',
				writes: [{ id: `${base('G2')}.Music-Provider.Spotify-Playlist`, value: 'Metal Christmas' }],
			},
		]);
		expect(musicFavorites(both, 2, () => null)[0].writes.map(write => write.id)).to.deep.equal([
			`${base('G1')}.Music-Provider.TuneIn`,
			`${base('G2')}.Music-Provider.TuneIn`,
		]);
		const view = buildMusicPage('MUSIK', both, () => null);
		expect(musicHeaderMessage(view)).to.equal('rm~hdr~MUSIK~FAVORITEN');
		expect(musicTapAt(view, 400, 30)).to.deep.equal({ kind: 'favorites' });
		expect(musicTapAt(page, 400, 30)).to.equal(undefined);
		expect(musicFavorites({ players: [office] }, 0, () => null)).to.deep.equal([]);
		const drawn = buildFavorites(themeOf('#FF6B2C'), 'Küche', ['BOB', 'METAL']);
		expect(drawnTapAt(drawn, 300, 90)?.action).to.equal('favorite:1');
	});
});
