import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import { CHART_RANGES, historyPoints, parseChartJson, type ChartPoint } from '../../../src/lib/chartpage';
import type { StateValue } from '../../../src/lib/draw';
import { DEFAULT_POSITION, hoursOfDay } from '../../../src/lib/energypage';
import type { PageConfig } from '../../../src/lib/pages';

/** how often the previews read the values, in ms */
const READ_EVERY = 2000;
const HISTORY_EVERY = 60_000;
const CLOCK_EVERY = 10_000;

const SocketContext = createContext<Connection | null>(null);

/** Makes the values of ioBroker available to all previews below it. */
export const LiveProvider = SocketContext.Provider;

/**
 * The current values for a preview: it asks for a datapoint while it draws, from then on the value is read again and
 * again.
 *
 * @returns value of a datapoint, undefined while it is unknown
 */
export function useLive(): (id: string) => StateValue | undefined {
	const socket = useContext(SocketContext);
	const [values, setValues] = useState<Record<string, StateValue | undefined>>({});
	const wanted = useRef(new Set<string>());
	const asked = useRef(new Set<string>());
	const alive = useRef(true);
	wanted.current = new Set();

	const read = useCallback(
		async (ids: string[]): Promise<void> => {
			if (!socket || ids.length === 0) {
				return;
			}
			const found = await Promise.all(
				ids.map(async (id): Promise<[string, StateValue | undefined]> => {
					try {
						return [id, (await socket.getState(id))?.val];
					} catch {
						return [id, undefined];
					}
				}),
			);
			if (alive.current) {
				// nothing new: no redraw
				setValues(old =>
					found.some(([id, value]) => old[id] !== value) ? { ...old, ...Object.fromEntries(found) } : old,
				);
			}
		},
		[socket],
	);

	useEffect(() => {
		alive.current = true;
		const timer = setInterval(() => {
			if (!document.hidden) {
				void read([...wanted.current]);
			}
		}, READ_EVERY);
		return () => {
			alive.current = false;
			clearInterval(timer);
		};
	}, [read]);

	// a datapoint that was just chosen shows its value at once
	useEffect(() => {
		const fresh = [...wanted.current].filter(id => !asked.current.has(id));
		asked.current = new Set(wanted.current);
		void read(fresh);
	});

	return id => {
		if (id) {
			wanted.current.add(id);
		}
		return values[id];
	};
}

/** The time, for previews that count minutes. */
export function useNow(): Date {
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), CLOCK_EVERY);
		return () => clearInterval(timer);
	}, []);
	return now;
}

/** Where ioBroker is, from its system settings. */
export function usePosition(): { latitude: number; longitude: number } {
	const socket = useContext(SocketContext);
	const [position, setPosition] = useState(DEFAULT_POSITION);
	useEffect(() => {
		let alive = true;
		socket
			?.getObject('system.config')
			.then(object => {
				const place = object?.common as { latitude?: unknown; longitude?: unknown } | undefined;
				const [latitude, longitude] = [Number(place?.latitude), Number(place?.longitude)];
				if (alive && latitude && longitude) {
					setPosition({ latitude, longitude });
				}
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [socket]);
	return position;
}

/**
 * Average of every hour of today, like the adapter reads it for the energy page.
 *
 * @param id recorded datapoint, undefined = nothing to read
 * @param history instance of the history adapter
 */
export function useDayHours(id: string | undefined, history: string | undefined): (number | undefined)[] {
	const socket = useContext(SocketContext);
	const [hours, setHours] = useState<(number | undefined)[]>([]);
	const instance = history?.trim();
	useEffect(() => {
		let alive = true;
		setHours([]);
		const load = (): void => {
			// half-typed names of an instance never answer
			if (!socket || !id || !instance || !/^[\w-]+\.\d+$/.test(instance)) {
				return;
			}
			const midnight = new Date().setHours(0, 0, 0, 0);
			socket
				.sendTo<{ result?: { ts: number; val: unknown }[] } | undefined>(instance, 'getHistory', {
					id,
					options: { start: midnight, end: Date.now(), aggregate: 'average', step: 3_600_000 },
				})
				.then(answer => {
					if (alive) {
						setHours(hoursOfDay(Array.isArray(answer?.result) ? answer.result : [], midnight));
					}
				})
				.catch(() => undefined);
		};
		load();
		const timer = setInterval(load, HISTORY_EVERY);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [socket, id, instance]);
	return hours;
}

/**
 * The points of chart pages for the last 24 hours, like the adapter reads them.
 *
 * @param live values from useLive
 * @returns points of a page, empty while they are unknown
 */
export function useChartPoints(live: (id: string) => StateValue | undefined): (page: PageConfig) => ChartPoint[] {
	const socket = useContext(SocketContext);
	const [charts, setCharts] = useState<Record<string, ChartPoint[]>>({});
	const wanted = useRef(new Map<string, [history: string, id: string]>());
	const asked = useRef(new Map<string, number>());
	const alive = useRef(true);
	wanted.current = new Map();

	const load = useCallback((): void => {
		for (const [key, [history, id]] of wanted.current) {
			if (!socket || Date.now() - (asked.current.get(key) ?? 0) < HISTORY_EVERY) {
				continue;
			}
			asked.current.set(key, Date.now());
			const range = CHART_RANGES[0];
			const end = Date.now();
			const span = range.hours * 3_600_000;
			socket
				.sendTo<{ result?: { ts: number; val: unknown }[] } | undefined>(history, 'getHistory', {
					id,
					options: { start: end - span, end, aggregate: 'average', step: span / range.points },
				})
				.then(answer => {
					const points = historyPoints(
						Array.isArray(answer?.result) ? answer.result : [],
						end,
						range.hours,
						range.points,
					);
					if (alive.current) {
						setCharts(old => ({ ...old, [key]: points }));
					}
				})
				.catch(() => undefined);
		}
	}, [socket]);

	useEffect(() => {
		alive.current = true;
		const timer = setInterval(load, READ_EVERY);
		return () => {
			alive.current = false;
			clearInterval(timer);
		};
	}, [load]);
	useEffect(load);

	return page => {
		const config = page.chart;
		if (config?.jsonId) {
			return parseChartJson(live(config.jsonId));
		}
		if (!config?.id) {
			return [];
		}
		const history = config.history || 'history.0';
		const key = `${history}|${config.id}`;
		wanted.current.set(key, [history, config.id]);
		return charts[key] ?? [];
	};
}
