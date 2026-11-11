/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Chart page: columns or a line from a history adapter or from a JSON datapoint.
import { ALIGN, AREA, Canvas, FONT, numberOf, type DrawnPage, type Theme } from './draw';
import type { ChartConfig } from './pages';
import { t } from './i18n';

const PLOT = { left: 56, top: 112, width: 390, height: 158 };
const LABEL_TOP = 276;
const LABEL_EVERY = 6;
const SUMMARY_TOP = 70;
const GRID_LINES = 3;
/** room above and below a line */
const LINE_MARGIN = 0.15;

export interface ChartPoint {
	label: string;
	value: number;
}

export const CHART_RANGES = [
	{
		get label(): string {
			return t('24 H');
		},
		hours: 24,
		points: 24,
	},
	{
		get label(): string {
			return t('7 TAGE');
		},
		hours: 168,
		points: 28,
	},
	{
		get label(): string {
			return t('30 TAGE');
		},
		hours: 720,
		points: 30,
	},
] as const;

/**
 * Reads points from a JSON datapoint: numbers, [label, value] or { label, value }.
 *
 * @param value value of the datapoint
 */
export function parseChartJson(value: unknown): ChartPoint[] {
	let data: unknown = value;
	if (typeof value === 'string') {
		try {
			data = JSON.parse(value);
		} catch {
			return [];
		}
	}
	if (!Array.isArray(data)) {
		return [];
	}
	return data.flatMap((entry: unknown, index): ChartPoint[] => {
		const pair = Array.isArray(entry)
			? { label: entry[0], value: entry[1] }
			: entry && typeof entry === 'object'
				? (entry as { label?: unknown; value?: unknown })
				: { label: String(index), value: entry };
		const number = numberOf(pair.value as number);
		return number === undefined ? [] : [{ label: String(pair.label ?? ''), value: number }];
	});
}

/**
 * Sorts history values into buckets.
 *
 * @param entries values of the history adapter
 * @param end end of the range in ms
 * @param hours length of the range
 * @param points number of buckets
 */
export function historyPoints(
	entries: { ts: number; val: unknown }[],
	end: number,
	hours: number,
	points: number,
): ChartPoint[] {
	const span = hours * 3_600_000;
	const start = end - span;
	const size = span / points;
	const sums = Array.from({ length: points }, () => ({ sum: 0, count: 0 }));
	for (const entry of entries) {
		const value = numberOf(entry.val as number);
		const index = Math.floor((entry.ts - start) / size);
		if (value !== undefined && index >= 0 && index < points) {
			sums[index].sum += value;
			sums[index].count++;
		}
	}
	return sums.flatMap(({ sum, count }, index): ChartPoint[] => {
		if (count === 0) {
			return [];
		}
		const date = new Date(start + index * size);
		const label =
			hours <= 24 ? `${String(date.getHours()).padStart(2, '0')}h` : `${date.getDate()}.${date.getMonth() + 1}.`;
		return [{ label, value: sum / count }];
	});
}

function format(value: number, config: ChartConfig | undefined): string {
	const places = config?.decimals ?? (Math.abs(value) >= 100 ? 0 : 1);
	return value
		.toFixed(places)
		.replace('.', ',')
		.replace(/^-(0(,0+)?)$/, '$1');
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings of the page
 * @param points what to show
 * @param range shown range
 */
export function buildChartPage(
	theme: Theme,
	title: string,
	config: ChartConfig | undefined,
	points: ChartPoint[],
	range: number,
): DrawnPage {
	const canvas = new Canvas(theme);
	const chip = config?.jsonId ? '' : CHART_RANGES[range].label;
	if (!config?.jsonId) {
		canvas.hit(330, 0, 150, 60, 'range');
	}
	canvas.box(AREA.left, AREA.top, AREA.width, AREA.bottom - AREA.top);
	if (points.length === 0) {
		canvas.text(40, 164, 400, 40, config?.id || config?.jsonId ? t('Keine Daten') : t('Kein Datenpunkt gewählt'), {
			color: theme.muted,
			align: ALIGN.center,
		});
		return canvas.build(title, chip);
	}
	const values = points.map(point => point.value);
	const high = Math.max(...values);
	const low = Math.min(...values);
	// columns stand on zero, a line uses the height it needs
	const line = config?.kind === 'line';
	const margin = (high - low) * LINE_MARGIN;
	const bottom = line ? Math.floor(low - margin) : Math.min(0, low);
	const roof = line ? Math.ceil(high + margin) : high;
	const top = roof === bottom ? bottom + 1 : roof;
	const unit = config?.unit ? ` ${config.unit}` : '';
	const summary = [
		[t('JETZT'), format(values[values.length - 1], config)],
		[t('MIN'), format(low, config)],
		[t('MAX'), format(high, config)],
	];
	summary.forEach(([label, value], i) => {
		const x = 34 + i * 140;
		canvas.text(x, SUMMARY_TOP, 60, 30, label, { font: FONT.small, color: theme.muted });
		canvas.text(x + 60, SUMMARY_TOP, 76, 30, `${value}${i === 0 ? unit : ''}`, {
			font: FONT.num24,
			color: i === 0 ? theme.accent : theme.text,
		});
	});
	for (let i = 0; i <= GRID_LINES; i++) {
		const y = PLOT.top + Math.round((PLOT.height * i) / GRID_LINES);
		canvas.line(PLOT.left, y, PLOT.left + PLOT.width, y, theme.tileAlt);
		canvas.text(26, y - 9, 28, 18, format(top - ((top - bottom) * i) / GRID_LINES, { ...config, decimals: 0 }), {
			font: FONT.small,
			color: theme.muted,
			align: ALIGN.right,
		});
	}
	const yOf = (value: number): number =>
		PLOT.top + PLOT.height - Math.round(((value - bottom) / (top - bottom)) * PLOT.height);
	const step = PLOT.width / points.length;
	if (config?.kind === 'line') {
		let last: [number, number] | undefined;
		points.forEach((point, i) => {
			const now: [number, number] = [PLOT.left + Math.round(i * step + step / 2), yOf(point.value)];
			if (last) {
				canvas.line(last[0], last[1], now[0], now[1], theme.accent);
				canvas.line(last[0], last[1] + 1, now[0], now[1] + 1, theme.accent);
			}
			last = now;
		});
	} else {
		points.forEach((point, i) => {
			const y = yOf(point.value);
			const width = Math.max(2, Math.floor(step) - 2);
			canvas.fill(PLOT.left + Math.round(i * step), y, width, PLOT.top + PLOT.height - y, theme.accent);
		});
	}
	const every = Math.max(1, Math.ceil(points.length / LABEL_EVERY));
	points.forEach((point, i) => {
		if (i % every === 0) {
			const x = PLOT.left + Math.round(i * step);
			canvas.text(x, LABEL_TOP, 58, 20, point.label, { font: FONT.small, color: theme.muted });
		}
	});
	return canvas.build(title, chip);
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param points what the page shows
 */
export function chartStatus(
	config: ChartConfig | undefined,
	points: ChartPoint[],
): { status: string; attention: boolean } {
	const last = points[points.length - 1];
	return {
		status: last ? `${format(last.value, config)}${config?.unit ? ` ${config.unit}` : ''}` : t('keine Daten'),
		attention: false,
	};
}
