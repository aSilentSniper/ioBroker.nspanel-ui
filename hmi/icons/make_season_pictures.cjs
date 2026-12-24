/* global document, Path2D -- draw() runs in the browser */
// Pictures for the seasonal boot animation: for every occasion the finished house (96 x 122) and its hat (84 x 50).
// The order of the file names is the order in the Nextion Editor, the first one is picture 38 (pj in Program.s).
// Run: node hmi/icons/make_season_pictures.cjs (needs the package playwright-core and Chrome)
const { chromium } = require('playwright-core');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

/** runs in the browser; coordinates as in page0.tm2.timer.txt */
function draw() {
	// cBg (2178) exactly as the display shows it, otherwise a box around the house could be seen
	const BG = '#081010';
	const TEXT = '#F2F3F5';
	const canvas = document.createElement('canvas');
	canvas.width = 480;
	canvas.height = 320;
	const g = canvas.getContext('2d');
	const fill = (x, y, w, h, color) => {
		g.fillStyle = color;
		g.fillRect(x, y, w, h);
	};
	const shape = (path, color) => {
		g.fillStyle = color;
		g.fill(new Path2D(path));
	};
	const round = (x, y, w, h, r, color) => {
		g.fillStyle = color;
		g.beginPath();
		g.roundRect(x, y, w, h, r);
		g.fill();
	};
	const line = (x, y, x2, y2) => {
		const steps = Math.max(Math.abs(x2 - x), Math.abs(y2 - y));
		for (let i = 0; i <= steps; i++) {
			fill(Math.round(x + ((x2 - x) * i) / steps), Math.round(y + ((y2 - y) * i) / steps), 1, 1, TEXT);
		}
	};
	const house = () => {
		fill(139, 109, 12, 19, '#E8B23A');
		for (const [x, y, x2, y2] of [
			[116, 97, 144, 72],
			[144, 72, 172, 97],
			[172, 128, 116, 128],
			[137, 107, 151, 107],
		]) {
			line(x, y, x2, y2);
			line(x, y + 1, x2, y2 + 1);
		}
		for (const [x, y, x2, y2] of [
			[172, 97, 172, 128],
			[116, 128, 116, 97],
			[137, 128, 137, 107],
			[151, 107, 151, 128],
		]) {
			line(x, y, x2, y2);
			line(x + 1, y, x2 + 1, y2);
		}
	};
	const seasons = {
		winter: {
			extras() {
				for (const [x, y, w, h] of [
					[100, 129, 90, 5],
					[102, 127, 16, 2],
					[105, 125, 9, 2],
					[172, 127, 18, 2],
					[176, 125, 11, 2],
					[180, 123, 5, 2],
				]) {
					fill(x, y, w, h, TEXT);
				}
				g.strokeStyle = TEXT;
				g.lineWidth = 6;
				g.lineCap = 'round';
				g.lineJoin = 'round';
				g.beginPath();
				g.moveTo(113, 98);
				g.lineTo(144.5, 70);
				g.lineTo(176, 98);
				g.stroke();
			},
			hat() {
				shape('M124 70C126 46 141 29 158 29C169 29 177 38 178 50L171 50C168 44 162 44 163 70Z', '#D92D20');
				round(119, 65, 50, 12, 6, TEXT);
				round(169, 47, 13, 13, 6.5, TEXT);
			},
		},
		silvester: {
			extras() {
				fill(180, 113, 8, 16, '#2E9E5B');
				fill(182, 104, 4, 9, '#2E9E5B');
				fill(182, 101, 4, 4, '#E8B23A');
				fill(180, 118, 8, 5, TEXT);
			},
			hat() {
				round(119, 69, 50, 7, 3, '#5F6875');
				shape('M128 70L125 37L163 37L160 70Z', '#5F6875');
				shape('M127.5 70L126.7 60L161.3 60L160.5 70Z', '#E8B23A');
			},
		},
	};
	const cut = (x, y, w, h) => {
		const part = document.createElement('canvas');
		part.width = w;
		part.height = h;
		part.getContext('2d').drawImage(canvas, -x, -y);
		return part.toDataURL('image/png').split(',')[1];
	};
	const pictures = {};
	Object.entries(seasons).forEach(([name, season], i) => {
		fill(0, 0, 480, 320, BG);
		house();
		season.extras();
		season.hat();
		pictures[`zz${i * 2}_${name}_house.png`] = cut(96, 14, 96, 122);
		fill(0, 0, 480, 320, BG);
		season.hat();
		pictures[`zz${i * 2 + 1}_${name}_hat.png`] = cut(108, 28, 84, 50);
	});
	return pictures;
}

(async () => {
	const browser = await chromium.launch({ channel: 'chrome', headless: true });
	const page = await browser.newPage();
	for (const [name, data] of Object.entries(await page.evaluate(draw))) {
		writeFileSync(join(__dirname, name), Buffer.from(data, 'base64'));
		console.log(name);
	}
	await browser.close();
})();
