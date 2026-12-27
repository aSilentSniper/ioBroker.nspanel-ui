// Pictures of the cars for the BYD page: the Sealion 7 and a neutral BYD for all other models,
// each in four colors and in gray for "no data" (112 x 232).
// The order of the file names is the order in the display software, the first one is picture 44 (CAR_PICTURE in the adapter).
// Run: node hmi/icons/make_car_pictures.cjs (needs the package playwright-core and Chrome)
const { chromium } = require('playwright-core');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const WIDTH = 112;
const HEIGHT = 232;
/** the car stands in the middle, 4 px below the upper edge */
const MIDDLE = 56;
const TOP = 4;
// cTile (6372) exactly as the display shows it, otherwise a box around the car could be seen
const TILE = '#181C21';

// b = paint, h = light, d = shadow, c = creases
const COLORS = {
	silver: { b: '#B4BCC8', h: '#E9EDF2', d: '#6E7785', c: '#858E9C' },
	white: { b: '#E4E7EB', h: '#FFFFFF', d: '#98A0AB', c: '#B3BAC4' },
	black: { b: '#3E444E', h: '#717A88', d: '#23272E', c: '#6B7482' },
	blue: { b: '#3F6E9C', h: '#7FAED9', d: '#24425F', c: '#28496A' },
	nodata: { b: '#5A616D', h: '#7A828F', d: '#3B414B', c: '#454C57' },
};

// half the width at every height, as a smooth curve through the points
const P = pts => y => {
	let i = 0;
	while (i < pts.length - 2 && y > pts[i + 1][0]) {
		i++;
	}
	const [y0, a] = pts[i],
		[y1, b] = pts[i + 1],
		q = pts[Math.max(0, i - 1)],
		r = pts[Math.min(pts.length - 1, i + 2)],
		h = y1 - y0,
		t = Math.max(0, Math.min(1, (y - y0) / h)),
		m0 = i ? ((b - q[1]) / (y1 - q[0])) * h : b - a,
		m1 = i < pts.length - 2 ? ((r[1] - a) / (r[0] - y0)) * h : b - a;
	return (
		(2 * t ** 3 - 3 * t * t + 1) * a +
		(t ** 3 - 2 * t * t + t) * m0 +
		(-2 * t ** 3 + 3 * t * t) * b +
		(t ** 3 - t * t) * m1
	);
};
const body = P([
	[0, 6],
	[2, 14],
	[6, 24],
	[12, 32],
	[22, 38.5],
	[36, 42],
	[52, 42.5],
	[80, 40.5],
	[112, 40],
	[140, 41.5],
	[164, 44],
	[186, 43.5],
	[204, 40],
	[215, 35],
	[221, 29],
	[224, 20],
]);
const glass = P([
	[64, 14],
	[66, 24],
	[70, 31],
	[78, 33],
	[96, 30],
	[130, 29],
	[160, 27.5],
	[180, 26.5],
	[194, 27],
	[197, 22],
]);
const side = (f, y0, y1, st = 1) => {
	let r = '';
	for (let y = y0; y <= y1; y += st) {
		r += `${(r ? 'L' : 'M') + f(y).toFixed(2)} ${y}`;
	}
	return r;
};
const sym = (f, y0, y1) => {
	let r = side(f, y0, y1);
	for (let y = y1; y >= y0; y--) {
		r += `L${(-f(y)).toFixed(2)} ${y}`;
	}
	return `${r}Z`;
};
const sealion7 = (cx, y, c, off) => {
	const u = 'g';

	const half = `<path d="M36 26Q45 24 45.5 38Q45.5 50 40 53" fill="#1C2026"/><path d="M41 158Q47 160 46.8 176Q46 190 41 193" fill="#1C2026"/>
<path d="M38 80Q50 76 52 82Q52 88 47 89L38 88Z" fill="${c.b}" stroke="${c.d}" stroke-width=".7"/><path d="M41 88L50 87" stroke="#14171C" stroke-width="1.6"/>`;
	const top = `<path d="M33.5 13.5Q38.5 21 40.5 36Q36 33 30 25Q24 18 17 13.5Q26 14.5 33.5 13.5Z" fill="#14181E"/><path d="M32.5 14.5Q38.5 22 40 34" stroke="#F4FAFF" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M20 14.6Q27 17.5 34 25" stroke="#CFE6F5" stroke-width="1" fill="none"/>
<path d="M12 9Q20 30 25.5 62" stroke="${c.c}" stroke-width="1.1" fill="none"/><path d="M13.4 9Q21.5 30 27 62" stroke="${c.h}" stroke-width=".8" fill="none" opacity=".8"/>
<path d="M37 78Q34 84 32 97Q31 130 30 160L33 184Q38 172 38.2 150Q38 110 37 78Z" fill="#10161D"/><path d="M31.5 116L38 117M31 151L38.2 152" stroke="${c.b}" stroke-width="1.6"/>
<path d="M40 116l0 6M41.6 150l0 6" stroke="${c.d}" stroke-width="1.2"/>
<path d="M33.5 211Q39 206 40.6 197Q36 203 27 208L0 211L0 214L20 213.6Z" fill="${off ? '#4A2A2C' : '#D3202B'}"/>`;
	return (
		`<g transform="translate(${cx} ${y})"><defs><linearGradient id="${u}"><stop offset="0" stop-color="${c.d}"/><stop offset=".13" stop-color="${c.b}"/><stop offset=".36" stop-color="${c.h}"/><stop offset=".5" stop-color="${c.b}"/><stop offset=".64" stop-color="${c.h}"/><stop offset=".87" stop-color="${c.b}"/><stop offset="1" stop-color="${c.d}"/></linearGradient><linearGradient id="${u}r" x2=".35" y2="1"><stop offset="0" stop-color="#3C4E61"/><stop offset=".3" stop-color="#1B2530"/><stop offset=".75" stop-color="#121920"/><stop offset="1" stop-color="#33424F"/></linearGradient></defs>${
			half
		}<g transform="scale(-1 1)">${half}</g><path d="${sym(body, 0, 224)}" fill="url(#${u})" stroke="${c.d}" stroke-width=".8"/>` +
		`<path d="M-17 5.5Q0 1.5 17 5.5" stroke="${c.c}" stroke-width=".9" fill="none"/>${
			top
		}<g transform="scale(-1 1)">${top}</g><path d="${sym(glass, 64, 197)}" fill="url(#${u}r)"/>` +
		`<path d="M-30.6 95Q0 88 30.6 95L30 99Q0 92-30 99Z" fill="${c.b}"/><path d="M-27.5 171Q0 175 27.5 171L28 177Q0 181-28 177Z" fill="${c.b}"/><path d="M-20 77Q0 71 14 74L-8 90Q-18 91-24 92Z" fill="#fff" opacity=".1"/>` +
		`<path d="M-31 203Q0 207.5 31 203" stroke="${c.h}" stroke-width="1.4" fill="none"/><path d="M-31 204.6Q0 209 31 204.6" stroke="${c.d}" stroke-width="1.1" fill="none"/></g>`
	);
};

const nBody = P([
	[0, 12],
	[1.5, 20],
	[5, 28],
	[11, 34.5],
	[20, 39.5],
	[33, 42.3],
	[58, 42.6],
	[110, 42],
	[150, 42.6],
	[176, 43],
	[192, 41.5],
	[203, 37.5],
	[210, 31],
	[214, 23],
]);
const nFront = P([
		[55, 12],
		[57, 23],
		[61, 31.5],
		[67, 34],
		[76, 32.5],
		[88, 30],
	]),
	nRear = P([
		[176, 28.5],
		[182, 30.5],
		[190, 32],
		[195, 30.5],
		[197, 24],
	]);
const neutral = (cx, y0, c, off) => {
	const y = y0 + 5,
		u = 'g',
		red = off ? '#4A2A2C' : '#D3202B';
	const under = `<path d="M36 25Q45.5 23 46 37Q46 51 40 54" fill="#1C2026"/><path d="M40 150Q46.4 152 46.4 167Q46 181 40 184" fill="#1C2026"/>
<path d="M38 70Q50 66 52.5 72.5Q52.5 79 47 80L38 79Z" fill="${c.b}" stroke="${c.d}" stroke-width=".7"/><path d="M41 79L50 78" stroke="#14171C" stroke-width="1.6"/>`;
	const top = `<path d="M19 9.5Q29 9.5 34.6 15Q39 21 40.6 32Q35 27 29.5 20Q25 15 19 13Z" fill="#14181E"/><path d="M22 10.6Q30 11 34.4 15.6Q38.4 21 39.8 29" stroke="#F4FAFF" stroke-width="1.7" fill="none" stroke-linecap="round"/>
<path d="M22 17Q27.5 32 29.5 53" stroke="${c.c}" stroke-width="1" fill="none"/><path d="M23.4 17Q29 32 31 53" stroke="${c.h}" stroke-width=".8" fill="none" opacity=".8"/>
<path d="M36.6 68Q33.8 76 33 90L33 166Q34 176 35.4 182Q38.6 172 39 150L39 100Q39 80 36.6 68Z" fill="#10161D"/><path d="M33 105L39.2 106M33 144L39.2 145" stroke="${c.b}" stroke-width="1.8"/>
<path d="M40.8 100l0 6M41.2 139l0 6" stroke="${c.d}" stroke-width="1.2"/>
<path d="M29.6 92Q30.6 128 29.4 166" stroke="#DCE2EA" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="${off ? 0.35 : 0.95}"/><path d="M28.2 92Q29.2 128 28 166" stroke="${c.d}" stroke-width=".9" fill="none"/>
<path d="M0 203.4L25 202Q34 200.5 40.8 192Q40 200 35 206Q30 207.4 0 207.4Z" fill="${red}"/>`;
	return (
		`<g transform="translate(${cx} ${y})"><defs><linearGradient id="${u}"><stop offset="0" stop-color="${c.d}"/><stop offset=".12" stop-color="${c.b}"/><stop offset=".3" stop-color="${c.h}"/><stop offset=".5" stop-color="${c.b}"/><stop offset=".7" stop-color="${c.h}"/><stop offset=".88" stop-color="${c.b}"/><stop offset="1" stop-color="${c.d}"/></linearGradient><linearGradient id="${u}r" x2=".35" y2="1"><stop offset="0" stop-color="#3C4E61"/><stop offset=".35" stop-color="#1B2530"/><stop offset="1" stop-color="#141C24"/></linearGradient></defs>${
			under
		}<g transform="scale(-1 1)">${under}</g><path d="${sym(nBody, 0, 214)}" fill="url(#${u})" stroke="${c.d}" stroke-width=".8"/>` +
		`<path d="M-20 10.8Q0 6.6 20 10.8" stroke="#14181E" stroke-width="2.4" fill="none"/>${
			top
		}<g transform="scale(-1 1)">${top}</g><path d="${sym(nFront, 55, 88)}" fill="url(#${u}r)"/><path d="M-22 65Q0 60 12 62L-8 80Q-18 81-25 82Z" fill="#fff" opacity=".1"/>` +
		`<path d="M-30 83.5Q0 78 30 83.5L30 90L-30 90Z" fill="${c.b}"/><rect x="-23.5" y="88" width="47" height="58" rx="5" fill="url(#${u}r)"/><path d="M-23.5 116H23.5" stroke="${c.c}" stroke-width="1.2"/>` +
		`<path d="${sym(nRear, 176, 197)}" fill="url(#${u}r)"/><path d="M-28.5 169Q0 173 28.5 169L30.5 179Q0 184-30.5 179Z" fill="${c.b}" stroke="${c.d}" stroke-width=".7"/><path d="M-9 180.4H9" stroke="${red}" stroke-width="1.3"/></g>`
	);
};

async function main() {
	const browser = await chromium.launch({ channel: 'chrome', headless: true });
	try {
		const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
		let number = 0;
		for (const [model, draw] of Object.entries({ sealion7, neutral })) {
			for (const [color, paint] of Object.entries(COLORS)) {
				const car = draw(MIDDLE, TOP, paint, color === 'nodata');
				await page.setContent(
					`<body style="margin:0;background:${TILE}"><svg width="${WIDTH}" height="${HEIGHT}" style="display:block">${car}</svg></body>`,
				);
				const picture = await page.screenshot({ path: join(__dirname, `zzc${number}_${model}_${color}.png`) });
				// the preview in the admin finds them by their number in the display software
				writeFileSync(join(__dirname, '../../admin/cars', `${44 + number}.png`), picture);
				number++;
			}
		}
	} finally {
		await browser.close();
	}
}

void main();
