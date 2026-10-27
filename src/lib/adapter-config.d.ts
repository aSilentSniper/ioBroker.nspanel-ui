// This file extends the AdapterConfig type from "@iobroker/types"

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
	namespace ioBroker {
		interface TileConfig {
			label: string;
			stateId: string;
		}

		interface AdapterConfig {
			mqttUrl: string;
			mqttUser: string;
			mqttPassword: string;
			panelTopic: string;
			tiles: TileConfig[];
			rooms: string;
		}
	}
}

// this is required so the above AdapterConfig is found by TypeScript / type checking
export {};
