// Where the adapter finds its MQTT broker: an instance of the ioBroker MQTT adapter, or an external broker.
import { t } from './i18n';

/** "adapter": an instance of the ioBroker MQTT adapter, "external": any broker by URL */
export type BrokerSource = 'adapter' | 'external';

/** the settings of an instance of the MQTT adapter that matter here */
export interface MqttInstance {
	/** e.g. "mqtt.0" */
	id: string;
	/** "server" (it is the broker) or "client" (it connects to another broker) */
	type?: string;
	bind?: string;
	port?: number | string;
	ssl?: boolean;
	/** broker address of a client */
	url?: string;
	user?: string;
	/** the password of the instance: ioBroker never hands it to another adapter (protectedNative), so this
	 * adapter keeps its own copy in its settings */
	pass?: string;
	/** host the instance runs on */
	host?: string;
	/** the instance is switched on */
	enabled?: boolean;
}

/** how to connect */
export interface BrokerTarget {
	url: string;
	user: string;
	password: string;
	/** a server instance with SSL uses its own certificate, which is mostly self-signed */
	selfSigned: boolean;
}

/**
 * Source of the broker. Settings saved before the choice existed always used an URL.
 *
 * @param value saved setting
 */
export function brokerSource(value: unknown): BrokerSource {
	return value === 'adapter' ? 'adapter' : 'external';
}

const ANY = ['', '0.0.0.0', '::'];

/**
 * Address of the broker that an MQTT instance is or connects to.
 *
 * @param instance settings of the instance
 * @param sameHost the instance runs on the host of this adapter
 * @param hostAddresses addresses of the host the instance runs on
 */
export function brokerFromInstance(instance: MqttInstance, sameHost: boolean, hostAddresses: string[]): BrokerTarget {
	const ssl = instance.ssl === true;
	const port = Number(instance.port) || 1883;
	if (instance.type === 'client') {
		// the instance itself connects to another broker: use the same one
		const host = (instance.url ?? '').trim() || '127.0.0.1';
		return {
			url: `${ssl ? 'mqtts' : 'mqtt'}://${host}:${port}`,
			user: instance.user ?? '',
			password: instance.pass ?? '',
			selfSigned: false,
		};
	}
	const bind = (instance.bind ?? '').trim();
	const ipv4 = hostAddresses.find(address => /^\d+\.\d+\.\d+\.\d+$/.test(address) && address !== '127.0.0.1');
	const host = !ANY.includes(bind) ? bind : sameHost ? '127.0.0.1' : (ipv4 ?? '127.0.0.1');
	return {
		url: `${ssl ? 'mqtts' : 'mqtt'}://${host.includes(':') ? `[${host}]` : host}:${port}`,
		user: instance.user ?? '',
		password: instance.pass ?? '',
		selfSigned: ssl,
	};
}

/**
 * The instance asks for a login: then the password has to be entered in this adapter too.
 *
 * @param instance settings of the instance
 */
export function needsPassword(instance: MqttInstance | undefined): boolean {
	return !!instance?.user?.trim();
}

/**
 * Short description of an MQTT instance for the selection.
 *
 * @param instance settings of the instance
 */
export function describeInstance(instance: MqttInstance): string {
	const port = Number(instance.port) || 1883;
	return instance.type === 'client'
		? t('%s: Client, verbunden mit %s', instance.id, `${instance.url || '?'}:${port}`)
		: t('%s: Broker auf Port %s', instance.id, port);
}

/**
 * What speaks against an MQTT instance, undefined when it fits.
 *
 * @param instance settings of the instance, undefined when it does not exist
 */
export function instanceProblem(instance: MqttInstance | undefined): string | undefined {
	if (!instance) {
		return t('Diese Instanz gibt es nicht mehr. Bitte eine andere wählen.');
	}
	if (instance.enabled === false) {
		return t('Die Instanz ist ausgeschaltet. Unter „Instanzen“ einschalten.');
	}
	return undefined;
}
