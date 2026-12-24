// Turns a document into paragraphs of plain text. The big parsers load only when needed.
import { realHan } from './pinyin.js';

const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const OK = 'Hai opens TXT, PDF, EPUB and DOCX files.';

function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('gb18030').decode(buf); }
}
async function epub(buf) {
  const zip = await (await import('jszip')).default.loadAsync(buf);
  const text = async (p) => { const f = zip.file(p); if (!f) throw new Error(`missing ${p}`); return f.async('string'); };
  const opf = xml(await text('META-INF/container.xml')).getElementsByTagNameNS('*', 'rootfile')[0].getAttribute('full-path');
  const book = xml(await text(opf)), href = {};
  for (const i of book.getElementsByTagNameNS('*', 'item')) href[i.getAttribute('id')] = i.getAttribute('href');
  const out = [];
  for (const r of book.getElementsByTagNameNS('*', 'itemref')) {
    const path = decodeURIComponent(new URL(href[r.getAttribute('idref')], `http://x/${opf}`).pathname.slice(1));
    const page = new DOMParser().parseFromString(await text(path), 'text/html');
    page.querySelectorAll('rt,rp,script,style').forEach((n) => n.remove());
    page.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,div,br,tr').forEach((n) => n.after('\n'));
    out.push(page.body.textContent);
  }
  return out.join('\n');
}
async function pdf(buf) {
  const lib = await import('pdfjs-dist');
  lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = lib.getDocument({ data: buf, cMapUrl: new URL('cmaps/', document.baseURI).href, cMapPacked: true, isEvalSupported: false });
  const file = await task.promise, lines = [];
  for (let n = 1; n <= file.numPages; n++) {
    let line = '';
    for (const i of (await (await file.getPage(n)).getTextContent()).items) { line += i.str; if (i.hasEOL) { lines.push(line); line = ''; } }
    lines.push(line);
  }
  await task.destroy();
  if (!lines.some((l) => l.trim())) throw new Error('This PDF is a scan with no text in it. Use “Read text on screen” to look up words from it.');
  // A PDF breaks lines at the page edge. Join a line to the next unless it ends a sentence or is short.
  const wide = Math.max(...lines.map((l) => l.length)) * 0.8;
  return lines.reduce((s, l) => s + l + (l.length < wide || /[。！？”」：.!?:]\s*$/.test(l) ? '\n' : /[a-z,]$/i.test(l) ? ' ' : ''), '');
}
export async function readFile(file) {
  const ext = file.name.split('.').pop().toLowerCase(), buf = await file.arrayBuffer();
  let text;
  try {
    if (ext === 'txt' || ext === 'md') text = decode(buf);
    else if (ext === 'docx') text = (await (await import('mammoth')).extractRawText({ arrayBuffer: buf })).value;
    else if (ext === 'epub') text = await epub(buf);
    else if (ext === 'pdf') text = await pdf(buf);
    else throw new Error(OK);
  } catch (e) { throw new Error(`${file.name} could not be opened. ${/^(This PDF|Hai opens)/.test(e.message) ? e.message : `The file may be damaged. ${OK}`}`); }
  const paras = paragraphs(text);
  if (!paras.length) throw new Error(`${file.name} has no text in it.`);
  return { title: file.name.replace(/\.[^.]+$/, ''), paras };
}
export const paragraphs = (text) => realHan(text).split(/\r?\n/).map((p) => p.replace(/[\t\u00a0]+/g, ' ').trim()).filter(Boolean);
