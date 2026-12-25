// Pages for questions people search for, made from the finished home page. Run after the site is built: npm run site
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const SITE = 'launch/site', conf = JSON.parse(readFileSync('launch/launch.json')), [user, repo] = conf.repo.split('/'), URL_ = `https://${user}.github.io/${repo}/`;
const home = readFileSync(`${SITE}/index.html`, 'utf8'), words = JSON.parse(readFileSync('public/data/words.json')), sounds = JSON.parse(readFileSync('public/data/sounds.json')), CHECKED = 'December 25, 2026';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), a = (href, text) => `<a href="${esc(href)}">${text}</a>`;
const { pretty } = await import('../src/pinyin.js');
const table = (head, rows) => `<div class="scroll" tabindex="0"><table><thead><tr>${head.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => (i ? `<td>${x}</td>` : `<th scope="row">${x}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const NOT = '<p>Hai is an independent project. It is not made by Pleco Software or connected with it.</p>';

const pages = [{
  slug: 'pleco-for-pc', nav: 'Pleco on a computer', title: 'Pleco for PC and Mac: is there a computer version?', h1: 'Looking for Pleco on your computer?',
  summary: 'Pleco has no Windows, Mac or web version. Here is what works on a computer instead, including Hai, a free Chinese dictionary you can try on this page.',
  body: `<h2>Is there a Pleco for Windows or Mac?</h2>
<p>No. ${a('https://www.pleco.com/products', 'Pleco’s product page')} lists iPhone, iPad and Android only (checked ${CHECKED}). In January 2026 Pleco’s developer wrote on ${a('https://plecoforums.com/goto/post?id=57681', 'the Pleco forum')} that a planned Mac beta had been dropped, and in March that a Mac release would come ${a('https://plecoforums.com/goto/post?id=57881', 'after a redesign of the iPhone app')}. No date was given. In 2020 the developer called a Windows version ${a('https://plecoforums.com/threads/pleco-desktop.303/page-19', '“a large complicated project”')}.</p>
<p>Be careful with any site that offers a “Pleco for PC” installer. It is not from Pleco.</p>
<h2>What you can use on a computer</h2>
${table(['Option', 'Runs on', 'Good for', 'Keep in mind'], [
    ['Hai', 'Windows, Mac (M1 or later), any browser', 'Looking words up, reading books and PDFs, flashcards, offline', 'New, made by one person. No recorded voices or paid dictionaries'],
    [a('https://bluestacks.com/campaign/com.pleco.chinesesystem/en', 'Pleco in an Android emulator'), 'Windows, Mac', 'Keeping Pleco itself', 'You run a whole Android system to open one app made for touch'],
    [a('https://www.mdbg.net/chinese/dictionary', 'MDBG'), 'Any browser, with separate Windows and Mac versions', 'Quick lookups online', 'The website needs a connection'],
    [a('https://github.com/cschiller/zhongwen', 'Zhongwen'), 'Browser extension', 'Pointing at words on web pages', 'Works in the browser only'],
    [a('https://wenlin.com', 'Wenlin'), 'Windows, Mac', 'Serious study of characters', 'Has a free version and a paid one'],
  ])}
<h2>How Hai compares with Pleco</h2>
${table(['', 'Hai on a computer', 'Pleco on a phone'], [
    ['Search by characters, pinyin or English', 'Yes', 'Yes'], ['Draw a character', 'Yes, with a mouse', 'Yes, with a finger. An enhanced version is paid'], ['Cantonese', 'Yes', 'Yes'], ['Hokkien, Teochew, Hakka, Shanghainese', 'Yes, with fewer words', 'Not listed'],
    ['Read your own files', 'TXT, PDF, EPUB, DOCX. Free', 'TXT, PDF, EPUB and others. Paid add-on'], ['Flashcards', 'Free', 'Simple version free, full version paid'], ['Professional dictionaries, such as Oxford', 'No', 'Yes, paid'], ['Recorded voices', 'No, uses your computer’s voice', 'Yes, partly paid'], ['Phone app', 'No', 'Yes'], ['Price', 'Free and open source', 'Free, with paid add-ons'],
  ])}
<p>Pleco’s side comes from ${a('https://www.pleco.com/products', 'its website')} and its store listing, checked ${CHECKED}.</p>
<p>If you mostly study on a phone, Pleco is the better choice. Many people will want both.</p>
<h2>Can I bring my Pleco flashcards?</h2>
<p>Yes. In Pleco, export your cards as a text file and send it to your computer. In Hai, open Flashcards and import the file. Hai reads the word, pinyin, meaning and category names. It does not carry over your review history.</p>${NOT}`,
}, {
  slug: 'draw-chinese-characters', nav: 'Draw a character', draw: true, title: 'Draw a Chinese character to look it up', h1: 'Draw a Chinese character',
  summary: 'Saw a character you can’t type? Draw it here with your mouse or finger to get its pinyin and meaning. Free, with no sign-up.',
  body: `<h2>How to draw a character so it is found</h2>
<p>Draw it large, and lift the pen between strokes. Stroke order does not matter. Matches appear while you draw, so you can often stop early. Click a match to see its pinyin and meaning.</p>
<p>If the right character does not show up, count the strokes again: a corner such as the one at the top right of 口 is one stroke, not two.</p>
<h2>Is what I draw sent anywhere?</h2><p>No. The matching runs in your browser, on this page.</p>
<h2>Other ways to find a character you can’t type</h2>
<p>By its parts: in the ${a('app/', 'full version')}, open Draw, then Parts, and type what you see. “Water every” finds 海. If you can copy the text, paste it into the search box above and Hai splits it into words.</p>
<h2>Which characters can it find?</h2><p>About 9,500, simplified and traditional. The shapes come from the open project ${a('https://github.com/skishore/makemeahanzi', 'Make Me a Hanzi')}.</p>`,
}, {
  slug: 'read-chinese-pdf-epub', nav: 'Read Chinese PDFs and books', title: 'Read a Chinese PDF or EPUB with a built-in dictionary', h1: 'Read Chinese PDFs and books',
  summary: 'Open a Chinese PDF, EPUB, Word or text file and click any word for its pinyin and meaning. Free on Windows, Mac and in your browser.',
  body: `<picture><img src="shots/reader-dark.webp" alt="A Chinese story with unknown words marked and the entry for 窗户 beside it" width="1200" height="760" loading="lazy"></picture>
<h2>How it works</h2><p>Open the ${a('app/?view=reader', 'reader')} and choose a file, or paste text. Hai splits the Chinese into words. Tell it your HSK level and it marks only the words you probably don’t know. Click one to see what it means, then save the word or its sentence as a flashcard.</p>
<h2>Which files work?</h2><p>PDF, EPUB, DOCX and TXT. The PDF must contain real text. If you can’t select the words in your PDF viewer, it is a scan, and Hai can’t open it as text. On a Mac, the app can read Chinese from the screen instead.</p>
<p>Books with copy protection, such as most Kindle purchases, do not open.</p>
<h2>Are my files uploaded?</h2><p>No. They are opened on your computer, also in the browser version.</p>
<h2>What it gets wrong</h2><p>Chinese has no spaces, so any program sometimes splits a sentence in the wrong place. You can always look up a shorter or longer piece yourself. Pinyin above the text shows the most common reading, which is not always the right one.</p>`,
}];

const KIND = {
  can: ['cantonese-dictionary', 'Cantonese', 'Jyutping', 'sik6 faan6', '食饭 “to eat”', 'CC-Canto and Wiktionary', (w) => w[9]],
  hok: ['hokkien-dictionary', 'Hokkien', 'Pe̍h-ōe-jī, the usual romanization for Taiwanese', 'chiah-png', '食饭 “to eat”', 'Wiktionary'],
  teo: ['teochew-dictionary', 'Teochew', 'Peng’im', '', '', 'Wiktionary'],
  wuu: ['shanghainese-dictionary', 'Shanghainese', 'Wugniu romanization', '', '', 'Wiktionary'],
};
const entries = new Map(); for (const w of words) if (w[3]) entries.set(w[1], (entries.get(w[1]) ?? 0) + 1);
for (const [kind, [slug, name, spelling, query, finds, source, read]] of Object.entries(KIND)) {
  const of = (w, i) => (read ? read(w) : sounds[kind][i]) || '', all = words.map((w, i) => [w, of(w, i)]).filter((x) => x[1]), n = Math.floor(all.length / 100) * 100;
  const easy = all.filter(([w]) => w[4] === 1 && w[5] && /^[nva]$/.test(w[6][0]) && entries.get(w[1]) === 1 && !/^\(|used|bound form|particle/.test(w[3])) // words with one plain meaning
    .sort((x, y) => x[0][5] - y[0][5]), seen = new Set(), rows = easy.filter(([w]) => !seen.has(w[1]) && seen.add(w[1])).slice(0, 60);
  pages.push({ slug, nav: `${name} dictionary`, plain: true, app: `app/?kind=${kind}`, title: `${name} dictionary for your computer, with English`, h1: `${name} dictionary`,
    summary: `Look up how words are said in ${name}, with English meanings. ${n.toLocaleString('en')} entries with a ${name} reading. Free, offline, for Windows, Mac and your browser.`,
    body: `<h2>Common words in ${name}</h2><p>The spelling is ${spelling}. A slash separates different ways to say the same word.</p>
${table(['Characters', name, 'Mandarin', 'Meaning'], rows.map(([w, r]) => [a(`https://en.wiktionary.org/wiki/${encodeURIComponent(w[0])}#Chinese`, `<span lang="zh">${esc(w[0] === w[1] ? w[0] : `${w[0]} ${w[1]}`)}</span>`), esc(r), esc(pretty(w[2])), esc(w[3].split('/').filter((x) => !x.startsWith('CL:')).slice(0, 2).join('; ').replace(/([\u3400-\u9fff]+)\|([\u3400-\u9fff]+)/g, '$2').replace(/\[[^\]]*\]/g, ''))]))}
<h2>Search by sound</h2><p>Open the ${a(`app/?kind=${kind}`, `browser version set to ${name}`)} or choose ${name} in Settings.${query ? ` Type <b>${query}</b>, for example, to find ${finds}.` : ''} You can leave out tones. Characters and English work too.</p>
<h2>What it does not have</h2><p>${kind === 'can' ? 'It has no recorded voices. It uses your computer’s Cantonese voice if one is installed.' : `It has no ${name} audio, and no grammar. The readings show how the characters are said, and everyday ${name} often uses a different word than Mandarin does. Speech also differs from town to town.`}</p>
<h2>Where the words come from</h2><p>Readings: ${source}. Meanings in this table: CC-CEDICT. All are CC BY-SA. Every entry in Hai links to its source.</p>` });
}

const CSS = `<style>.guide-page{max-width:820px;padding-top:clamp(40px,6vw,72px)}.guide-page h2{margin:48px 0 12px;font-size:24px}.guide-page p{margin:0 0 14px;font-size:17px}.guide-page picture{margin:8px 0 0}.scroll{overflow-x:auto;margin:8px 0 20px}table{border-collapse:collapse;width:100%;min-width:560px;font-size:15px}th,td{text-align:left;vertical-align:top;padding:10px 14px 10px 0;border-bottom:1px solid var(--line);font-weight:400}thead th{color:var(--dim);font-size:14px}tbody th{font-weight:500}td{color:#c3ccd8}td:not(:empty),th{overflow-wrap:break-word}.home{margin:0!important;display:flex;align-items:center;gap:10px;font:inherit!important;font-weight:600!important}.guide-page+.plain{margin-top:72px}.hero.one{display:block;padding-bottom:56px}</style>`;
const links = (from) => `<nav class="guides" aria-label="Guides">${pages.filter((p) => p.slug !== from).map((p) => a(`${p.slug}/`, p.nav)).join('')}</nav>`;
const GUIDES = '<style>.guides{display:flex;flex-wrap:wrap;height:auto;gap:4px 22px;padding:0 0 20px;font-weight:500}.guides a{margin:0;font-size:14px;color:var(--dim)}</style>';
const put = (html, from, to) => { if (!html.includes(from)) throw new Error(`The home page changed, and this is missing: ${from.slice(0, 60)}`); return html.replace(from, () => to); };
const cut = (html, start, end, to) => { const i = html.indexOf(start), j = html.indexOf(end, i); if (i < 0 || j < 0) throw new Error(`The home page changed near ${start}`); return html.slice(0, i) + to + html.slice(j); };
for (const p of pages) {
  const url = `${URL_}${p.slug}/`; let h = home.replaceAll(esc(conf.title), esc(p.title)).replaceAll(esc(conf.summary), esc(p.summary));
  h = put(h, `rel="canonical" href="${URL_}"`, `rel="canonical" href="${url}"`); h = put(h, `property="og:url" content="${URL_}"`, `property="og:url" content="${url}"`);
  h = put(h, '<meta charset="utf-8">', '<meta charset="utf-8"><base href="../">'); h = put(h, '</head>', `${CSS}${GUIDES}</head>`);
  h = put(h, '<nav><img src="icon.png" alt="">Hai<', '<nav><a class="home" href="./"><img src="icon.png" alt="">Hai</a><'); h = put(h, `<h1>${esc(conf.headline)}</h1>`, `<h1>${esc(p.h1)}</h1>`);
  h = cut(h, '<main class="wrap">', '</main>', `<main class="wrap guide-page">${p.body}`); h = cut(h, '<section><h2>Questions</h2>', '</div></div>\n<footer', '');
  if (p.app) h = put(h, 'id="demo" href="app/"', `id="demo" href="${p.app}"`);
  if (p.plain) { h = cut(h, '<section class="look"', '</div></div></header>', ''); h = put(h, 'class="hero"', 'class="hero one"'); h = put(h, '<script type="module" src="lookup.js"></script>', ''); }
  if (p.draw) { h = put(h, '<body>', '<body data-start="draw">'); h = put(h, '</head>', '<style>@media(max-width:960px){.hero{gap:20px}.look{order:-1}}</style></head>'); }
  h = put(h, '<footer class="wrap">', `<footer class="wrap">${links(p.slug)}`);
  mkdirSync(`${SITE}/${p.slug}`, { recursive: true }); writeFileSync(`${SITE}/${p.slug}/index.html`, h);
}
const app = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: conf.name, description: conf.summary, url: URL_, applicationCategory: 'EducationalApplication', operatingSystem: 'Windows 10 or later, macOS', softwareVersion: conf.version, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } };
writeFileSync(`${SITE}/index.html`, put(put(home, '</head>', `${GUIDES}<script type="application/ld+json">${JSON.stringify(app)}</script></head>`), '<footer class="wrap">', `<footer class="wrap">${links('')}`));
const day = new Date().toISOString().slice(0, 10);
writeFileSync(`${SITE}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...pages.map((p) => `${p.slug}/`)].map((p) => `<url><loc>${URL_}${p}</loc><lastmod>${day}</lastmod></url>`).join('')}</urlset>\n`);
const PROOF = 'b00cfb981232c1c7d799a75dc40758c4'; writeFileSync(`${SITE}/${PROOF}.txt`, PROOF); // public on purpose: shows Bing that this site sent the list of pages (indexnow.org)
writeFileSync(`${SITE}/google0cee5990e01c49a8.html`, 'google-site-verification: google0cee5990e01c49a8.html'); // Search Console: removing it ends access
console.log(`${pages.length} guides and a sitemap: ${pages.map((p) => p.slug).join(', ')}`);
