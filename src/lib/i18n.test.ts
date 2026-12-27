import { expect } from 'chai';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import { decimal, language, setLanguage, t } from './i18n';
import { EN } from './i18n-en';
import { UPDATE_DRIVER, UPDATE_TASMOTA, UPDATE_TFT } from './device';
import { PIN_MISSING } from './pinpage';
import { WEEKDAYS } from './protocol';

const ROOT = join(__dirname, '..', '..');

/** texts passed to t() as a variable: they must be translated too */
const DYNAMIC = [
	...WEEKDAYS,
	...['SONNTAG', 'MONTAG', 'DIENSTAG', 'MITTWOCH', 'DONNERSTAG', 'FREITAG', 'SAMSTAG'],
	UPDATE_TFT,
	UPDATE_DRIVER,
	UPDATE_TASMOTA,
	PIN_MISSING,
	// buttons of the shutter detail: the German word is also the action
	...['HOCH', 'STOPP', 'RUNTER'],
	// errors of an update, translated when the admin shows them
	'Datei fehlt im Adapter',
	'Eigene Adresse nicht gefunden, bitte in den Einstellungen eintragen',
];

function sources(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			return sources(path);
		}
		return /\.tsx?$/.test(entry.name) && !/\.test\.ts$|\.d\.ts$/.test(entry.name) ? [path] : [];
	});
}

/** every text in t('…') of the admin and the adapter */
export function usedTexts(): string[] {
	const found = new Set<string>();
	for (const file of [...sources(join(ROOT, 'src')), ...sources(join(ROOT, 'admin', 'src'))]) {
		const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
		const visit = (node: ts.Node): void => {
			if (
				ts.isCallExpression(node) &&
				ts.isIdentifier(node.expression) &&
				node.expression.text === 't' &&
				node.arguments[0] &&
				(ts.isStringLiteral(node.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(node.arguments[0]))
			) {
				found.add(node.arguments[0].text);
			}
			ts.forEachChild(node, visit);
		};
		visit(source);
	}
	return [...found];
}

describe('i18n', () => {
	it('writes decimals with a comma in German, with a point in English', () => {
		setLanguage('de');
		expect(decimal('21.5')).to.equal('21,5');
		setLanguage('en');
		expect(decimal('21.5')).to.equal('21.5');
		setLanguage('de');
	});

	afterEach(() => setLanguage('de'));

	it('keeps German as it is and fills placeholders in order', () => {
		setLanguage('de');
		expect(t('Panel „%s“ meldet sich', 'Flur')).to.equal('Panel „Flur“ meldet sich');
	});

	it('gives English to every other language', () => {
		setLanguage('fr');
		expect(language()).to.equal('en');
		expect(t('Panel „%s“ meldet sich', 'Flur')).to.equal('Panel “Flur” reports');
		setLanguage('de-AT');
		expect(language()).to.equal('de');
	});

	it('has an English text for every text of the admin and the panel', () => {
		const missing = [...usedTexts(), ...DYNAMIC].filter(text => EN[text] === undefined);
		expect(missing, missing.join('\n')).to.deep.equal([]);
	});

	it('keeps the placeholders of every text', () => {
		const count = (text: string): number => text.split('%s').length - 1;
		const wrong = Object.entries(EN).filter(([de, en]) => count(de) !== count(en));
		expect(wrong.map(([de]) => de)).to.deep.equal([]);
	});

	it('has no English text that nothing uses', () => {
		const used = new Set([...usedTexts(), ...DYNAMIC]);
		expect(Object.keys(EN).filter(text => !used.has(text))).to.deep.equal([]);
	});
});
