// This file extends the AdapterConfig type from "@iobroker/types"

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
	namespace ioBroker {
		interface WeatherDayConfig {
			iconId: string;
			minId: string;
			maxId: string;
		}

		interface AdapterConfig {
			/** "adapter": an instance of the ioBroker MQTT adapter, "external" (or missing): mqttUrl */
			mqttSource?: string;
			/** instance of the MQTT adapter, e.g. mqtt.0 */
			mqttInstance?: string;
			mqttUrl: string;
			/** language of the panel texts: "de", "en" or empty for the language of ioBroker */
			panelLanguage: string;
			mqttUser: string;
			mqttPassword: string;
			/** the panels of this instance */
			panels: import('./panelconfig').PanelEntry[];
			/** own address for updates, empty = find it out */
			updateHost: string;
			/** TCP port the panels fetch updates from */
			updatePort: number;
			/** passwords of the guest networks by page id as JSON, stored encrypted */
			wifiPasswords: string;
			/** four digits that protect pages on the panel, stored encrypted */
			pinCode: string;
			/** accent color like #FF6B2C */
			accent: string;
			/** datapoints that put a notice on the panel */
			noticeRules: import('./notice').NoticeRule[];
			rooms: string;
			pages: string;
			/** floor names, e.g. EG, OG */
			floors: string[];
			/** tile page a floor shows instead of the floor plan: page id by floor name */
			floorPages: Record<string, string>;
			planTitle: string;
			/** seconds without touch until the screensaver, 0 = never */
			saverTimeout: number;
			/** seconds without touch until the panel returns to its start page, 0 = never */
			homeAfter: number;
			/** backlight in percent */
			dimActive: number;
			dimSaver: number;
			/** switch the backlight off at night, or down to nightDim */
			nightOff: boolean;
			/** start and end of the night, e.g. 23:00 and 06:00 */
			nightFrom: string;
			nightTo: string;
			/** seconds a touch wakes the panel at night, 0 = never */
			nightWake: number;
			/** backlight in percent at night, 0 = off */
			nightDim: number;
			/** at night the first tap only lights up the screensaver, the second one opens the start page */
			nightLightFirst: boolean;
			/** seasonal decoration: off, by date or always the chosen occasion */
			seasonMode: 'off' | 'auto' | 'fixed';
			seasonFixed: import('./season').SeasonId;
			/** occasions left out by date */
			seasonSkipped: import('./season').SeasonId[];
			seasonBoot: boolean;
			seasonSaver: boolean;
			/** winter on the screensaver; the pause comes every x minutes for y seconds */
			seasonWinter: import('./season').WinterMode;
			seasonPauseEvery: number;
			seasonPauseSeconds: number;
			/** fireworks at New Year, also while the night mode is on */
			seasonMidnight: boolean;
			seasonMidnightAtNight: boolean;
			/** key of WEATHER_PRESETS or "custom" */
			weatherSource: string;
			weatherInstance: number;
			weatherTempId: string;
			weatherIconId: string;
			weatherTextId: string;
			weatherFeelsId: string;
			weatherWindId: string;
			/** unit of the wind datapoint: ms, kmh or mph */
			weatherWindUnit: 'ms' | 'kmh' | 'mph';
			weatherDays: WeatherDayConfig[];
		}
	}
}

// this is required so the above AdapterConfig is found by TypeScript / type checking
export {};
