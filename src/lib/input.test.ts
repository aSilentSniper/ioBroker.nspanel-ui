import { expect } from 'chai';
import { mqttUrlProblem, numberRange, parseNumber } from './input';

describe('input', () => {
	it('reads numbers with a comma', () => {
		expect(parseNumber(' 2,5 ')).to.deep.equal({ value: 2.5 });
		expect(parseNumber('-2', { min: -10 })).to.deep.equal({ value: -2 });
	});

	it('treats an empty field as no value', () => {
		expect(parseNumber('  ')).to.deep.equal({});
	});

	it('rejects text and numbers outside the limits', () => {
		expect(parseNumber('abc').error).to.equal('Keine Zahl');
		expect(parseNumber('500', { min: 0, max: 100 }).error).to.equal('Erlaubt: 0 bis 100');
		expect(parseNumber('0', { min: 1 }).error).to.equal('Erlaubt: mindestens 1');
		expect(parseNumber('1.5', { integer: true }).error).to.equal('Nur ganze Zahlen');
	});

	it('says the range', () => {
		expect(numberRange({ max: 10 })).to.equal('höchstens 10');
		expect(numberRange({})).to.equal('');
	});

	it('checks the broker address', () => {
		expect(mqttUrlProblem('mqtt://192.168.1.10:1883')).to.equal(undefined);
		expect(mqttUrlProblem('mqtts://broker.local')).to.equal(undefined);
		expect(mqttUrlProblem('')).to.match(/Ohne Adresse/);
		expect(mqttUrlProblem('192.168.1.10')).to.match(/Keine gültige|mqtt:\/\//);
		expect(mqttUrlProblem('http://broker.local')).to.match(/mqtt:\/\//);
	});
});
