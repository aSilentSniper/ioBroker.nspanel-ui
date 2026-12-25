import { expect } from 'chai';
import {
	moveSpotifyFavorite,
	playUriId,
	spotifyPlay,
	readSpotifyValue,
	spotifyDevices,
	spotifyInstance,
	spotifyPlaylists,
	spotifyUri,
	spotifyValue,
} from './spotify';

const LIST = 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M';

describe('spotify favorites', () => {
	it('understands links and URIs', () => {
		expect(spotifyUri('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=ab_c-1')).to.equal(LIST);
		expect(spotifyUri(' https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M ')).to.equal(LIST);
		expect(spotifyUri('open.spotify.com/album/abc')).to.equal('spotify:album:abc');
		expect(spotifyUri(LIST)).to.equal(LIST);
		expect(spotifyUri('https://example.com/playlist/abc')).to.equal(undefined);
		expect(spotifyUri('Metal Christmas')).to.equal(undefined);
	});

	it('knows its datapoint', () => {
		expect(spotifyInstance(playUriId(1))).to.equal(1);
		expect(spotifyInstance('spotify-premium.0.player.play')).to.equal(undefined);
		expect(spotifyInstance(undefined)).to.equal(undefined);
	});

	it('writes what the adapter expects and reads it again', () => {
		expect(spotifyValue({ uri: LIST, device: '' })).to.equal(LIST);
		expect(spotifyValue({ uri: '', device: '' })).to.equal(undefined);
		expect(spotifyValue({ uri: LIST, device: 'd1' })).to.equal(`{"device_id":"d1","context_uri":"${LIST}"}`);
		expect(spotifyValue({ uri: 'spotify:track:a', device: 'd1' })).to.equal(
			'{"device_id":"d1","uris":["spotify:track:a"]}',
		);
		for (const uri of ['', LIST, 'spotify:track:a']) {
			for (const device of ['', 'd1']) {
				expect(readSpotifyValue(spotifyValue({ uri, device }))).to.deep.equal({ uri, device });
			}
		}
	});

	it('leaves values alone that say more', () => {
		expect(readSpotifyValue(`{"context_uri":"${LIST}","offset":{"position":4}}`)).to.equal(undefined);
		expect(readSpotifyValue('{"uris":["a","b"]}')).to.equal(undefined);
		expect(readSpotifyValue('{kaputt')).to.equal(undefined);
		const broken = { name: 'A', id: playUriId(0), value: '{kaputt' };
		expect(moveSpotifyFavorite(broken, [])).to.equal(broken);
	});

	it('finds devices and playlists in the object tree', () => {
		expect(
			spotifyDevices({
				'spotify-premium.0.devices.b.id': { val: 'b!' },
				'spotify-premium.0.devices.b.name': { val: 'Küche' },
				'spotify-premium.0.devices.b.isRestricted': { val: false },
				'spotify-premium.1.devices.a.id': { val: 'a' },
				'spotify-premium.1.devices.a.name': { val: 'Büro' },
				'spotify-premium.1.devices.a.isRestricted': { val: true },
				'spotify-premium.0.devices.deviceList': { val: 'b' },
				'spotify-premium.0.devices.c.id': null,
			}),
		).to.deep.equal([
			{ instance: 1, id: 'a', name: 'Büro', restricted: true },
			{ instance: 0, id: 'b!', name: 'Küche', restricted: false },
		]);
		expect(
			spotifyPlaylists({
				'spotify-premium.0.playlists.my-name-37i9dQZF1DXcBWIGoYBM5M': 'Hits',
				'spotify-premium.0.playlists': 'Playlists',
			}),
		).to.deep.equal([{ instance: 0, uri: LIST, name: 'Hits' }]);
	});

	it('starts anywhere in the list in random order', () => {
		const value = `{"device_id":"d1","context_uri":"${LIST}"}`;
		expect(spotifyPlay(value, false, 78, 0.5)).to.deep.equal({ uri: LIST, device: 'd1' });
		expect(spotifyPlay(value, true, 78, 0.5)).to.deep.equal({ uri: LIST, device: 'd1', offset: 39 });
		expect(spotifyPlay(LIST, true, 78, 0.9999)).to.deep.equal({ uri: LIST, offset: 77 });
		expect(spotifyPlay(value, true, 0, 0.5)).to.deep.equal({ uri: LIST, device: 'd1' });
		expect(spotifyPlay('{"uris":["a","b"]}', true, 5, 0)).to.equal(undefined);
	});

	it('takes the device of the same adapter instance', () => {
		const favorite = { name: 'A', id: playUriId(1), value: `{"device_id":"x","context_uri":"${LIST}"}` };
		const device = { instance: 0, id: 'y', name: 'Büro', restricted: false };
		expect(moveSpotifyFavorite(favorite, [device]).value).to.equal(`{"context_uri":"${LIST}"}`);
		expect(moveSpotifyFavorite(favorite, [device, { ...device, instance: 1, id: 'z' }]).value).to.equal(
			`{"device_id":"z","context_uri":"${LIST}"}`,
		);
	});
});
