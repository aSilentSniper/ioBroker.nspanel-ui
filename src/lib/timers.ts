// Timers of the adapter: they end with the adapter, none fires after unload. Without an adapter (tests) Node's own.

/** a running timer, whatever the source hands out */
export type TimerHandle = unknown;

/** what the classes outside the adapter need to wait */
export interface Timers {
	setTimeout: (callback: () => void, ms: number) => TimerHandle;
	clearTimeout: (timer: TimerHandle) => void;
	delay: (ms: number) => Promise<void>;
}

/** Node's timers, for code running without an adapter */
export const nodeTimers: Timers = {
	setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
	clearTimeout: timer => globalThis.clearTimeout(timer as NodeJS.Timeout),
	delay: ms => new Promise(resolve => globalThis.setTimeout(resolve, ms)),
};

/**
 * The timers of an adapter.
 *
 * @param adapter the running adapter
 */
export function adapterTimers(adapter: ioBroker.Adapter): Timers {
	return {
		setTimeout: (callback, ms) => adapter.setTimeout(callback, ms),
		clearTimeout: timer => adapter.clearTimeout(timer as ioBroker.Timeout | undefined),
		delay: ms => adapter.delay(ms),
	};
}
