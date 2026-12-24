const $ = (id) => document.getElementById(id), store = chrome.storage.local;
async function draw() {
  const { saved = [], off } = await store.get(['saved', 'off']);
  $('on').checked = !off; $('send').disabled = $('clear').disabled = !saved.length;
  $('note').textContent = saved.length ? `${saved.length} saved ${saved.length === 1 ? 'word' : 'words'}. They stay here until you clear them.` : 'Point at Chinese on a page and press S to save the word here.';
  $('list').replaceChildren(...saved.toReversed().map((w) => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'), x = document.createElement('button'); b.textContent = w.s; b.lang = 'zh'; s.textContent = w.d; x.textContent = '×'; x.ariaLabel = `Remove ${w.s}`; x.onclick = async () => { await store.set({ saved: ((await store.get('saved')).saved ?? []).filter((y) => y.id !== w.id) }); draw(); }; li.append(b, s, x); return li; }));
}
$('on').onchange = () => store.set({ off: !$('on').checked });
$('clear').onclick = async () => { await store.set({ saved: [] }); draw(); };
$('send').onclick = async () => {
  const { saved = [] } = await store.get('saved');
  // The app takes up to 500 words at a time and skips any it already has
  chrome.tabs.create({ url: `hai://save?${saved.slice(-500).map((w) => `w=${encodeURIComponent(w.id)}`).join('&')}` });
};
draw();
