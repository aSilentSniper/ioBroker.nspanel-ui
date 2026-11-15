import { expect } from 'chai';
import { SYMBOLS, symbolGlyph } from './symbols';

describe('symbols', () => {
	it('keeps the letters of the font', () => {
		expect(symbolGlyph('lightbulb')).to.equal('!');
		expect(symbolGlyph('playlist-music')!.charCodeAt(0)).to.equal(0xaa);
	});

	it('has no brand logos and shows the replaced Spotify logo as playlist-music', () => {
		expect(SYMBOLS).not.to.include('spotify');
		expect(symbolGlyph('spotify')).to.equal(symbolGlyph('playlist-music'));
	});

	it('knows no unknown symbols', () => {
		expect(symbolGlyph('nothing')).to.equal(undefined);
	});
});
