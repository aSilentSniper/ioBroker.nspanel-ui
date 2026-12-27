import type { PageType } from '../../../src/lib/pages';
import { t } from '../../../src/lib/i18n';

/** names of the page types */
export const TYPE_INFO: Record<PageType, { label: string; sub: string; kind: string }> = {
	tiles: {
		get label(): string {
			return t('Kachelseite');
		},
		get sub(): string {
			return t('3 × 2 freie Plätze');
		},
		get kind(): string {
			return t('Kachelseite');
		},
	},
	trash: {
		get label(): string {
			return t('Müll');
		},
		get sub(): string {
			return t('Kalender, nächste Termine');
		},
		get kind(): string {
			return t('Listenseite · Müll');
		},
	},
	departures: {
		get label(): string {
			return t('Abfahrten');
		},
		get sub(): string {
			return t('Haltestelle, nächste Verbindungen');
		},
		get kind(): string {
			return t('Listenseite · Abfahrten');
		},
	},
	energy: {
		get label(): string {
			return t('Energie');
		},
		get sub(): string {
			return t('Netzbezug, Phasen, Heute');
		},
		get kind(): string {
			return t('Energieseite');
		},
	},
	wallbox: {
		get label(): string {
			return t('Wallbox');
		},
		get sub(): string {
			return t('Laden, Leistung, Start/Stopp');
		},
		get kind(): string {
			return t('Wallboxseite');
		},
	},
	shutters: {
		get label(): string {
			return t('Rollos');
		},
		get sub(): string {
			return t('alle Rollos, Filter, ▲ ▼');
		},
		get kind(): string {
			return t('Rolloseite');
		},
	},
	screen: {
		get label(): string {
			return t('Leinwand');
		},
		get sub(): string {
			return t('Hoch, Runter, Kino-Szene');
		},
		get kind(): string {
			return t('Leinwandseite');
		},
	},
	network: {
		get label(): string {
			return t('Netzwerk');
		},
		get sub(): string {
			return t('Speed, Geräte, Gast-WLAN-QR');
		},
		get kind(): string {
			return t('Netzwerkseite');
		},
	},
	music: {
		get label(): string {
			return t('Musik');
		},
		get sub(): string {
			return t('Alexa, Spotify oder frei');
		},
		get kind(): string {
			return t('Musikseite');
		},
	},
	service: {
		get label(): string {
			return t('Service');
		},
		get sub(): string {
			return t('Update, Info, Relais, Neustart, mit PIN');
		},
		get kind(): string {
			return t('Serviceseite');
		},
	},
	climate: {
		get label(): string {
			return t('Thermostat');
		},
		get sub(): string {
			return t('Heizkreise, Soll, Betriebsart');
		},
		get kind(): string {
			return t('Thermostatseite');
		},
	},
	alarm: {
		get label(): string {
			return t('Alarm');
		},
		get sub(): string {
			return t('Scharf, unscharf, mit PIN');
		},
		get kind(): string {
			return t('Alarmseite');
		},
	},
	chart: {
		get label(): string {
			return t('Diagramm');
		},
		get sub(): string {
			return t('Säulen oder Linie aus dem Verlauf');
		},
		get kind(): string {
			return t('Diagrammseite');
		},
	},
	robot: {
		get label(): string {
			return t('Saugroboter');
		},
		get sub(): string {
			return t('Räume, Status, Akku, auch Valetudo');
		},
		get kind(): string {
			return t('Saugroboterseite');
		},
	},
	car: {
		get label(): string {
			return t('Auto');
		},
		get sub(): string {
			return t('Akku, Reichweite, Laden, auch BYD');
		},
		get kind(): string {
			return t('Autoseite');
		},
	},
	schedule: {
		get label(): string {
			return t('Zeitplan');
		},
		get sub(): string {
			return t('Schaltzeiten, am Panel änderbar');
		},
		get kind(): string {
			return t('Zeitplanseite');
		},
	},
};

/**
 * Name of a page type.
 *
 * @param type the type
 */
export function pageTypeLabel(type: PageType): string {
	return TYPE_INFO[type].label;
}
