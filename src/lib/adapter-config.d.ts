// This file extends the AdapterConfig type from "@iobroker/types"

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
	namespace ioBroker {
		interface TileConfig {
			label: string;
			stateId: string;
		}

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
			tiles: TileConfig[];
			rooms: string;
			/** floor names, e.g. EG, OG */
			floors: string[];
			planTitle: string;
			/** seconds without touch until the screensaver, 0 = never */
			saverTimeout: number;
			/** backlight in percent */
			dimActive: number;
			dimSaver: number;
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
