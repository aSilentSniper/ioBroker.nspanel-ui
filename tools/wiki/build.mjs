// Checks the documentation in docs/de and docs/en and turns it into the pages of the GitHub wiki.
//
//   node tools/wiki/build.mjs            only check
//   node tools/wiki/build.mjs <folder>   check, then write the wiki pages into this folder
//   node tools/wiki/build.mjs --fix      renew the navigation of all pages in docs/, then check
//
// The navigation (path at the top, jump marks, back and next at the bottom) stands between comments in the pages.
// The wiki has one flat folder for both languages, so a page is named after its heading, and links and
// pictures become absolute addresses. A new page needs an entry in pages.json.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const REPO = 'aSilentSniper/ioBroker.nspanel-ui';
const WIKI = `https://github.com/${REPO}/wiki`;
const FILES = `https://github.com/${REPO}/blob/main`;
const RAW = `https://raw.githubusercontent.com/${REPO}/main`;
const LANGUAGES = ['de', 'en'];
const TEXTS = {
	de: { language: 'Deutsch', overview: 'Übersicht', onPage: 'Auf dieser Seite' },
	en: { language: 'English', overview: 'Overview', onPage: 'On this page' },
};
/** a page with at least so many sections gets jump marks */
const TOC_FROM = 3;
const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const LINK = /(!?)\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^)\s]+)\)/g;

const groups = JSON.parse(readFileSync(join(HERE, 'pages.json'), 'utf8'));
/** [German name, English name] of every page, the overview first */
const pairs = [['README', 'README'], ...groups.flatMap(group => group.pages)];
const errors = [];

/**
 * Address of a heading, as GitHub makes it.
 *
 * @param {string} heading text of the heading
 */
function anchor(heading) {
	return heading
		.replace(/[`*]/g, '')
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s_-]/gu, '')
		.replace(/\s/g, '-');
}

/**
 * Applies a change to everything outside of code.
 *
 * @param {string} text Markdown
 * @param {(part: string) => string} change what to do with it
 */
function outsideCode(text, change) {
	return text
		.split(/(^[ \t]*```[\s\S]*?^[ \t]*```|`[^`\n]+`)/m)
		.map((part, i) => (i % 2 ? part : change(part)))
		.join('');
}

/**
 * Anchors of all headings.
 *
 * @param {string} text Markdown
 */
function anchorsOf(text) {
	const plain = text.replace(/^[ \t]*```[\s\S]*?^[ \t]*```/gm, '');
	return [...plain.matchAll(/^#{1,6} (.+)$/gm)].map(match => anchor(match[1]));
}

/**
 * Puts a part of the navigation between its comments.
 *
 * @param {string} name name of the part
 * @param {string} text Markdown
 */
function block(name, text) {
	return `<!-- ${name} -->\n${text}\n<!-- /${name} -->`;
}

/**
 * A page without its navigation.
 *
 * @param {string} text Markdown
 */
function withoutNavigation(text) {
	return text.replace(/\n*<!-- (nav|toc|next) -->[\s\S]*?<!-- \/\1 -->\n*/g, '\n\n').trim();
}

/**
 * Jump marks to the sections. A page with one long section lists the parts of it.
 *
 * @param {string} text Markdown
 */
function jumpMarks(text) {
	const plain = text.replace(/^[ \t]*```[\s\S]*?^[ \t]*```/gm, '');
	const headings = [...plain.matchAll(/^(##|###) (.+)$/gm)].map(match => ({
		level: match[1].length,
		text: match[2],
	}));
	const sections = headings.filter(heading => heading.level === 2);
	const shown = headings.length - sections.length > 4 ? headings : sections;
	return shown.length < TOC_FROM
		? ''
		: shown.map(heading => `[${heading.text}](#${anchor(heading.text)})`).join(' · ');
}

/**
 * The page with its navigation as it has to be.
 *
 * @param {string} lang language of the page
 * @param {string[]} pair names of the page
 * @param {string} text Markdown
 * @param {(pair: string[]) => string} titleOf heading of a page in this language
 */
function withNavigation(lang, pair, text, titleOf) {
	const own = LANGUAGES.indexOf(lang);
	const other = 1 - own;
	const texts = TEXTS[lang];
	const language = `[${TEXTS[LANGUAGES[other]].language}](../${LANGUAGES[other]}/${pair[other]}.md)`;
	const body = withoutNavigation(text);
	if (pair[0] === 'README') {
		return `${block('nav', language)}\n\n${body}\n`;
	}
	const group = groups.find(entry => entry.pages.some(page => page[0] === pair[0]));
	const path = `[${texts.overview}](README.md) › [${group[lang]}](README.md#${anchor(group[lang])}) › **${titleOf(pair)}**`;
	const marks = jumpMarks(body);
	const toc = marks ? `\n\n${block('toc', `**${texts.onPage}:** ${marks}`)}` : '';
	const at = pairs.findIndex(page => page[0] === pair[0]);
	const before = pairs[at - 1];
	const after = pairs[at + 1];
	const next = [
		before[0] === 'README' ? '' : `← [${titleOf(before)}](${before[own]}.md)`,
		`[${texts.overview}](README.md)`,
		after ? `[${titleOf(after)}](${after[own]}.md) →` : '',
	].filter(part => part !== '');
	return `${block('nav', `${path} · ${language}`)}\n\n${body.replace(/^# .+$/m, heading => heading + toc)}\n\n${block('next', `---\n\n${next.join(' · ')}`)}\n`;
}

/** all pages by their path in the repository */
const pages = new Map();
for (const pair of pairs) {
	LANGUAGES.forEach((lang, i) => {
		const path = `docs/${lang}/${pair[i]}.md`;
		if (!existsSync(join(ROOT, path))) {
			errors.push(`${path}: missing`);
			return;
		}
		const text = readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
		const heading = /^# (.+)$/m.exec(text)?.[1] ?? '';
		const title = pair[0] === 'README' ? TEXTS[lang].overview : heading;
		if (!heading) {
			errors.push(`${path}: no heading`);
		} else if (/[\\/:*?"<>|]/.test(title)) {
			errors.push(`${path}: the heading cannot be a file name`);
		}
		pages.set(path, { lang, pair, text, title, name: title.replace(/\s+/g, '-') });
	});
}

const FIX = process.argv[2] === '--fix';
for (const [path, page] of pages) {
	const titleOf = pair => pages.get(`docs/${page.lang}/${pair[LANGUAGES.indexOf(page.lang)]}.md`)?.title ?? '';
	const wanted = withNavigation(page.lang, page.pair, page.text, titleOf);
	if (wanted === page.text) {
		continue;
	}
	if (FIX) {
		writeFileSync(join(ROOT, path), wanted);
		page.text = wanted;
	} else {
		errors.push(`${path}: the navigation is out of date, run node tools/wiki/build.mjs --fix`);
	}
}

// every page must be in the list, and the wiki does not tell apart upper and lower case
for (const lang of LANGUAGES) {
	for (const file of readdirSync(join(ROOT, 'docs', lang)).filter(name => name.endsWith('.md'))) {
		if (!pages.has(`docs/${lang}/${file}`)) {
			errors.push(`docs/${lang}/${file}: not in tools/wiki/pages.json`);
		}
	}
}
const names = new Map([['home', 'Home']]);
for (const [path, page] of pages) {
	const key = page.name.toLowerCase();
	if (names.has(key)) {
		errors.push(`${path}: the wiki already has a page called ${page.name} (${names.get(key)})`);
	}
	names.set(key, path);
}

const used = new Set();
/**
 * Where a link leads in the wiki.
 *
 * @param {string} from path of the page
 * @param {string} target as written
 * @param {boolean} image is it a picture
 */
function wikiLink(from, target, image) {
	if (/^[a-z]+:/i.test(target)) {
		return target;
	}
	const [file, hash] = target.split('#');
	const path = file ? posix.join(posix.dirname(from), decodeURI(file)) : from;
	if (!existsSync(join(ROOT, path))) {
		errors.push(`${from}: ${target} does not exist`);
		return target;
	}
	if (hash && path.endsWith('.md')) {
		const text = pages.get(path)?.text ?? readFileSync(join(ROOT, path), 'utf8');
		if (!anchorsOf(text).includes(decodeURIComponent(hash))) {
			errors.push(`${from}: ${target}: no such heading`);
		}
	}
	const end = hash ? `#${hash}` : '';
	if (image) {
		used.add(path);
		const lang = pages.get(from)?.lang;
		if (lang && path.startsWith('docs/img/') && !path.startsWith(`docs/img/${lang}/`)) {
			errors.push(`${from}: ${target} belongs to the other language`);
		}
		return `${RAW}/${path}`;
	}
	const page = pages.get(path);
	return page ? `${WIKI}/${encodeURIComponent(page.name)}${end}` : `${FILES}/${path}${end}`;
}

/**
 * Checks all links of a text and makes them absolute.
 *
 * @param {string} path of the text
 * @param {string} text Markdown
 */
function convert(path, text) {
	return outsideCode(text, part => {
		// a picture that is a link itself has an inner and an outer address; the inner one comes first
		const inner = part.replace(IMAGE, (all, label, target) => `![${label}](${wikiLink(path, target, true)})`);
		return inner.replace(LINK, (all, image, label, target) =>
			image ? all : `[${label}](${wikiLink(path, target, false)})`,
		);
	});
}

const output = new Map();
for (const [path, page] of pages) {
	// the wiki shows the title itself
	output.set(`${page.name}.md`, convert(path, page.text).replace(/^# .+\n+/m, ''));
}

// the README links into the documentation as well
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
convert('README.md', readme);
const wikiNames = new Set([...pages.values()].map(page => page.name));
for (const [, name] of readme.matchAll(/\/ioBroker\.nspanel-ui\/wiki\/([^)#\s]+)/g)) {
	if (!wikiNames.has(decodeURIComponent(name))) {
		errors.push(`README.md: no wiki page ${decodeURIComponent(name)}`);
	}
}

for (const lang of LANGUAGES) {
	const folder = join(ROOT, 'docs/img', lang);
	for (const file of readdirSync(folder)) {
		if (!used.has(`docs/img/${lang}/${file}`)) {
			errors.push(`docs/img/${lang}/${file}: used nowhere`);
		}
	}
}

if (errors.length > 0) {
	console.error(errors.join('\n'));
	process.exit(1);
}

const address = path => `${WIKI}/${encodeURIComponent(pages.get(path).name)}`;
const link = path => `[${pages.get(path).title}](${address(path)})`;
const note = '<!-- made by tools/wiki/build.mjs from docs/, changes here get lost -->\n';
// both languages share one sidebar: the groups fold in, so it stays short
output.set(
	'_Sidebar.md',
	`${note}**[NSPanel UI](${WIKI})**\n\n${LANGUAGES.map((lang, i) =>
		[
			`### ${TEXTS[lang].language}\n`,
			`${link(`docs/${lang}/README.md`)}\n`,
			...groups.map(
				group =>
					`<details><summary><b>${group[lang]}</b></summary>\n\n${group.pages.map(pair => `- ${link(`docs/${lang}/${pair[i]}.md`)}`).join('\n')}\n\n</details>\n`,
			),
		].join('\n'),
	).join('\n')}`,
);
const picture = (lang, name, page) =>
	`[![${pages.get(page).title}](${RAW}/docs/img/${lang}/${name}.png)](${address(page)})`;
const start = {
	de: ['Einrichtung', 'Umstieg', 'Seiten', 'Fehlersuche'],
	en: ['Setup', 'Migration', 'Pages', 'Troubleshooting'],
};
output.set(
	'Home.md',
	`${note}${[
		'| Deutsch | English |',
		'| --- | --- |',
		`| ${picture('de', 'panel-plan', 'docs/de/README.md')} | ${picture('en', 'panel-plan', 'docs/en/README.md')} |`,
		`| **[Zur Anleitung →](${address('docs/de/README.md')})** | **[To the guide →](${address('docs/en/README.md')})** |`,
		...start.de.map((page, i) => `| ${link(`docs/de/${page}.md`)} | ${link(`docs/en/${start.en[i]}.md`)} |`),
	].join('\n')}\n`,
);
output.set(
	'_Footer.md',
	`${note}Dieses Wiki entsteht aus dem Ordner [docs](https://github.com/${REPO}/tree/main/docs), Änderungen bitte dort. · This wiki is made from the folder [docs](https://github.com/${REPO}/tree/main/docs), please suggest changes there.\n`,
);

const target = FIX ? undefined : process.argv[2];
if (target) {
	mkdirSync(target, { recursive: true });
	for (const [file, text] of output) {
		writeFileSync(join(target, file), text);
	}
	console.log(`${output.size} files written to ${relative(process.cwd(), resolve(target)) || '.'}`);
} else {
	console.log(`${pages.size} pages, ${used.size} pictures: all links work`);
}
