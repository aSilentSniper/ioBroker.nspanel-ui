import { expect } from 'chai';
import {
	buildWeatherView,
	formatTemp,
	resolveWeather,
	symbolFromIcon,
	weatherMessages,
	weatherStateIds,
	type WeatherConfig,
} from './weather';

const CONFIG: WeatherConfig = {
	tempId: 'w.temp',
	iconId: 'w.icon',
	textId: 'w.text',
	days: [
		{ iconId: 'd0.icon', minId: 'd0.min', maxId: 'd0.max' },
		{ iconId: 'd1.icon', minId: 'd1.min', maxId: 'd1.max' },
	],
};

describe('weather', () => {
	it('maps icon names to symbols', () => {
		expect(symbolFromIcon('clear-day')).to.equal(0);
		expect(symbolFromIcon('clear-night')).to.equal(1);
		expect(symbolFromIcon('partly-cloudy-day')).to.equal(2);
		expect(symbolFromIcon('mostly-clear-night')).to.equal(1);
		expect(symbolFromIcon('cloudy')).to.equal(3);
		expect(symbolFromIcon('fog')).to.equal(4);
		expect(symbolFromIcon('possible-rain-day')).to.equal(5);
		expect(symbolFromIcon('drizzle')).to.equal(5);
		expect(symbolFromIcon('sleet')).to.equal(6);
		expect(symbolFromIcon('thunderstorm')).to.equal(7);
		expect(symbolFromIcon(undefined)).to.equal(3);
		expect(symbolFromIcon(42)).to.equal(3);
	});

	it('formats temperatures', () => {
		expect(formatTemp(7.4)).to.equal('7°');
		expect(formatTemp('-2.6')).to.equal('-3°');
		expect(formatTemp(-0.2)).to.equal('0°');
		expect(formatTemp(null)).to.equal('-');
		expect(formatTemp('abc')).to.equal('-');
	});

	it('lists the datapoints without duplicates and gaps', () => {
		expect(weatherStateIds({ ...CONFIG, textId: '', days: [CONFIG.days[0]] })).to.deep.equal([
			'w.temp',
			'w.icon',
			'd0.icon',
			'd0.min',
			'd0.max',
		]);
	});

	it('builds the view and the messages', () => {
		const values: Record<string, unknown> = {
			'w.temp': 7.4,
			'w.icon': 'partly-cloudy-day',
			'w.text': 'Teils bewölkt',
			'd0.icon': 'light-rain',
			'd0.min': 3.2,
			'd0.max': 9.7,
			'd1.icon': 'clear-day',
			'd1.min': -1,
		};
		// 2026-10-28 is a Wednesday
		const view = buildWeatherView(CONFIG, id => values[id], new Date(2026, 9, 28));
		expect(view.days.map(d => d.label)).to.deep.equal(['HEUTE', 'DO']);
		expect(weatherMessages(view)).to.deep.equal([
			'wx~2~7°~Teils bewölkt',
			'fc~0~HEUTE~5~10° / 3°',
			'fc~1~DO~0~-° / -1°',
		]);
	});

	it('resolves presets and custom datapoints', () => {
		const preset = resolveWeather('pirate-weather', 1, CONFIG);
		expect(preset.tempId).to.equal('pirate-weather.1.weather.currently.temperature');
		expect(preset.days).to.have.length(5);
		expect(preset.days[2].minId).to.equal('pirate-weather.1.weather.daily.02.temperatureMin');
		expect(resolveWeather('custom', 0, CONFIG)).to.equal(CONFIG);
		expect(resolveWeather('pirate-weather', -3, CONFIG).tempId).to.contain('pirate-weather.0.');
	});
});
