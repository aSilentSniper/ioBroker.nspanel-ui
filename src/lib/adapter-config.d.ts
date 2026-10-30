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
			mqttUrl: string;
			mqttUser: string;
			mqttPassword: string;
			panelTopic: string;
			rooms: string;
			pages: string;
			/** floor names, e.g. EG, OG */
			floors: string[];
			planTitle: string;
			/** seconds without touch until the screensaver, 0 = never */
			saverTimeout: number;
			/** backlight in percent */
			dimActive: number;
			dimSaver: number;
			/** switch the backlight off at night */
			nightOff: boolean;
			/** start and end of the night, e.g. 23:00 and 06:00 */
			nightFrom: string;
			nightTo: string;
			/** seconds a touch wakes the panel at night, 0 = never */
			nightWake: number;
			/** relay a button switches: none, 1 or 2 */
			button1Target: string;
			button2Target: string;
			/** press that switches it: single, double or long */
			button1Gesture: string;
			button2Gesture: string;
			/** foreign state a button toggles, empty = none */
			button1State: string;
			button2State: string;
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
