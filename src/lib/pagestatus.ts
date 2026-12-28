// Symbol and status of a page: for the menu, for floor plan tiles that open it, and for the previews in the admin.
import { alarmStatus } from './alarmpage';
import { carStatus, carTile } from './carpage';
import { chartStatus, type ChartPoint } from './chartpage';
import { climateStatus } from './climatepage';
import { departuresId, departuresStatus } from './departurepage';
import type { StateValue } from './draw';
import { t } from './i18n';
import { musicStatus } from './musicpage';
import { networkStatus } from './networkpage';
import { iconOf, PAGE_ICONS, type PageConfig, type PageIcon, type PageType, type ScheduleItem } from './pages';
import type { SymbolName } from './symbols';
import { energyStatus, wallboxStatus } from './powerpage';
import { robotStatus } from './robotpage';
import { scheduleStatus } from './schedulepage';
import { screenStatus } from './screenpage';
import { serviceStatus } from './servicepage';
import { shuttersStatus } from './shutterpage';
import { pageNeedsPin } from './pinpage';
import type { PageTileInfo } from './roompage';
import { trashJsonId, trashStatus } from './trashpage';

/** symbols of the page tiles; the menu has pictures for some kinds only */
const TYPE_SYMBOLS: Record<PageType, SymbolName> = {
	tiles: 'home',
	trash: 'trash-can',
	departures: 'train',
	energy: 'lightning-bolt',
	wallbox: 'ev-station',
	shutters: 'blinds',
	screen: 'projector-screen',
	network: 'wifi',
	music: 'music',
	service: 'cog',
	climate: 'thermostat',
	alarm: 'shield-home',
	chart: 'chart-bar',
	schedule: 'calendar-clock',
	robot: 'robot-vacuum',
	car: 'car-electric',
};
/** symbols chosen for the menu, the same in the panel font */
export const ICON_SYMBOLS: Record<PageIcon, SymbolName> = {
	bin: 'trash-can',
	car: 'car',
	bolt: 'lightning-bolt',
	wifi: 'wifi',
	train: 'train',
	note: 'music',
	grid: 'home',
};

/** what a menu entry or a floor plan tile shows of a page */
export interface PageStatus {
	/** number of the symbol */
	icon: number;
	status: string;
	/** drawn in the accent color */
	attention: boolean;
}

/** data of a page that is in no datapoint */
export interface PageData {
	/** points of a chart page */
	points: (page: PageConfig) => ChartPoint[];
	/** switching times with the changes made on the panel */
	schedule: (page: PageConfig) => ScheduleItem[];
}

function statusOf(
	page: PageConfig,
	get: (id: string) => StateValue | undefined,
	now: Date,
	data: PageData,
): Omit<PageStatus, 'icon'> {
	const known = (id: string): StateValue => get(id) ?? null;
	switch (page.type) {
		case 'climate':
			return climateStatus(page.climate, get);
		case 'alarm':
			return alarmStatus(page.alarm, get);
		case 'robot':
			return robotStatus(page.robot, get);
		case 'car':
			return carStatus(page.car, get);
		case 'chart':
			return chartStatus(page.chart, data.points(page));
		case 'schedule':
			return scheduleStatus(data.schedule(page), now);
		case 'trash':
			return trashStatus(page.trash, get(trashJsonId(page.trash)), now);
		case 'energy':
			return energyStatus(page.energy, get);
		case 'wallbox':
			return wallboxStatus(page.wallbox, get);
		case 'service':
			return serviceStatus();
		case 'music':
			return musicStatus(page.music, known);
		case 'network':
			return networkStatus(page.network, known);
		case 'screen':
			return screenStatus(page.screen, known);
		case 'shutters':
			return shuttersStatus(page.shutters, known);
		case 'departures':
			return departuresStatus(page.departures, get(departuresId(page.departures)), now);
		default: {
			const count = (page.tiles ?? []).length;
			return { status: count === 1 ? t('1 Kachel') : t('%s Kacheln', count), attention: false };
		}
	}
}

/**
 * Symbol and status of a page.
 *
 * @param page page settings
 * @param get current value of a datapoint
 * @param now current time
 * @param data chart points and switching times
 */
export function pageStatus(
	page: PageConfig,
	get: (id: string) => StateValue | undefined,
	now: Date,
	data: PageData,
): PageStatus {
	return { icon: PAGE_ICONS.indexOf(iconOf(page)), ...statusOf(page, get, now, data) };
}

/**
 * Symbol of a page: the chosen one, or the one of its type.
 *
 * @param page page settings
 */
export function pageSymbol(page: PageConfig): string {
	return page.symbol ?? (page.icon ? ICON_SYMBOLS[page.icon] : TYPE_SYMBOLS[page.type]);
}

/**
 * What a page tile shows of its page.
 *
 * @param page the page, undefined if it is gone or none is chosen
 * @param get current value of a datapoint
 * @param now current time
 * @param data chart points and switching times
 */
export function pageTileInfo(
	page: PageConfig | undefined,
	get: (id: string) => StateValue | undefined,
	now: Date,
	data: PageData,
): PageTileInfo {
	if (!page) {
		return { name: '', symbol: 'alert', status: t('Seite fehlt'), attention: 'none' };
	}
	if (page.type === 'car') {
		const tile = carTile(page.car, get);
		return { name: page.name, symbol: pageSymbol(page), ...tile, mark: pageNeedsPin(page) ? 'lock' : undefined };
	}
	const { status, attention } = statusOf(page, get, now, data);
	return {
		name: page.name,
		symbol: pageSymbol(page),
		status: status && status !== '--' ? status : t('Tippen: Öffnen'),
		attention: attention ? (page.type === 'alarm' ? 'alarm' : 'accent') : 'none',
		mark: pageNeedsPin(page) ? 'lock' : 'chevron-right',
	};
}
