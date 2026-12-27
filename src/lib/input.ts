import { t } from './i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Pure checks for admin input fields.

export interface NumberRule {
	min?: number;
	max?: number;
	/** only whole numbers */
	integer?: boolean;
}

export interface ParsedNumber {
	/** the number, undefined when empty or not allowed */
	value?: number;
	/** why the text is not allowed, undefined when it is */
	error?: string;
}

/**
 * Text that says which numbers a field takes: "0 bis 100", "mindestens 1", "höchstens 10".
 *
 * @param rule limits
 */
export function numberRange(rule: NumberRule): string {
	const { min, max } = rule;
	if (min !== undefined && max !== undefined) {
		return t('%s bis %s', min, max);
	}
	if (min !== undefined) {
		return t('mindestens %s', min);
	}
	return max !== undefined ? t('höchstens %s', max) : '';
}

/**
 * Reads a number typed into a field. Accepts a comma as decimal point.
 *
 * @param text what is in the field
 * @param rule limits
 */
export function parseNumber(text: string, rule: NumberRule = {}): ParsedNumber {
	const input = text.trim().replace(',', '.');
	if (input === '') {
		return {};
	}
	const value = Number(input);
	if (!Number.isFinite(value)) {
		return { error: t('Keine Zahl') };
	}
	if (rule.integer && !Number.isInteger(value)) {
		return { error: t('Nur ganze Zahlen') };
	}
	if ((rule.min !== undefined && value < rule.min) || (rule.max !== undefined && value > rule.max)) {
		return { error: t('Erlaubt: %s', numberRange(rule)) };
	}
	return { value };
}

const MQTT_PROTOCOLS = ['mqtt:', 'mqtts:', 'tcp:', 'tls:', 'ws:', 'wss:'];

/**
 * What is wrong with the address of the MQTT broker, undefined when it looks right.
 *
 * @param url address as typed
 */
export function mqttUrlProblem(url: string): string | undefined {
	const text = url.trim();
	if (text === '') {
		return t('Ohne Adresse verbindet sich der Adapter nicht.');
	}
	let parsed: URL;
	try {
		parsed = new URL(text);
	} catch {
		return t('Keine gültige Adresse, so sieht sie aus: mqtt://192.168.1.10:1883');
	}
	if (!MQTT_PROTOCOLS.includes(parsed.protocol)) {
		return t('Die Adresse muss mit mqtt:// beginnen (oder mqtts://, ws://, wss://).');
	}
	return parsed.hostname === '' ? t('Es fehlt der Server, z. B. mqtt://192.168.1.10:1883') : undefined;
}
