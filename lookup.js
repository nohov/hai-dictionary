// src/pinyin.js
var on = {
	a: "āáǎà",
	e: "ēéěè",
	i: "īíǐì",
	o: "ōóǒò",
	u: "ūúǔù",
	ü: "ǖǘǚǜ"
}, t = /[\u3400-\u9fff\u{20000}-\u{3ffff}]/u, n = (e) => e.replace(/[\u2e80-\u2fdf\uf900-\ufaff]/g, (e) => e.normalize("NFKC"));
function r(e) {
	let t = /^([a-zü]+)([1-5])$/i.exec(e);
	if (!t) return {
		text: e,
		tone: 0
	};
	let n = +t[2], r = t[1];
	if (n === 5) return {
		text: r,
		tone: n
	};
	let i = r.toLowerCase(), a = i.search(/[ae]/);
	if (a < 0 && (a = i.indexOf("ou")), a < 0 && (a = Math.max(...[..."iouü"].map((e) => i.lastIndexOf(e)))), a < 0) return {
		text: r,
		tone: n
	};
	let o = on[i[a]][n - 1];
	return {
		text: r.slice(0, a) + (r[a] === i[a] ? o : o.toUpperCase()) + r.slice(a + 1),
		tone: n
	};
}
var i = (e) => e.split(" ").filter(Boolean).map(r), a = (e) => i(e).map((e) => e.text).join(" "), o = (e) => e.toLowerCase().replace(/ü/g, "v").replace(/[^a-z]/g, "");
function s(e) {
	let t = [];
	for (let n of e.toLowerCase().replace(/u:/g, "ü").normalize("NFD")) {
		let e = t[t.length - 1], r = "̄́̌̀".indexOf(n);
		/[a-z]/.test(n) ? t.push([n, 0]) : e && (r >= 0 ? e[1] = r + 1 : n === "̈" && e[0] === "u" ? e[0] = "v" : /[1-5]/.test(n) && (e[1] = +n));
	}
	return t;
}
function c(e, t) {
	let n = 0;
	for (let r of e.toLowerCase().split(" ")) {
		let i = +(/[1-5]$/.exec(r)?.[0] ?? 0);
		for (let e of o(r)) {
			if (n === t.length) return 1;
			if (e !== t[n][0] || t[n][1] && t[n][1] !== i) return 0;
			n++;
		}
		if (n === t.length) return e.toLowerCase().trimEnd().endsWith(r) && o(e).length === n ? 3 : 2;
	}
	return 0;
}
var l = Object.entries({
	zh: "ㄓ",
	ch: "ㄔ",
	sh: "ㄕ",
	b: "ㄅ",
	p: "ㄆ",
	m: "ㄇ",
	f: "ㄈ",
	d: "ㄉ",
	t: "ㄊ",
	n: "ㄋ",
	l: "ㄌ",
	g: "ㄍ",
	k: "ㄎ",
	h: "ㄏ",
	j: "ㄐ",
	q: "ㄑ",
	x: "ㄒ",
	r: "ㄖ",
	z: "ㄗ",
	c: "ㄘ",
	s: "ㄙ"
}), u = {
	a: "ㄚ",
	o: "ㄛ",
	e: "ㄜ",
	ai: "ㄞ",
	ei: "ㄟ",
	ao: "ㄠ",
	ou: "ㄡ",
	an: "ㄢ",
	en: "ㄣ",
	ang: "ㄤ",
	eng: "ㄥ",
	er: "ㄦ",
	i: "ㄧ",
	ia: "ㄧㄚ",
	io: "ㄧㄛ",
	ie: "ㄧㄝ",
	iai: "ㄧㄞ",
	iao: "ㄧㄠ",
	iu: "ㄧㄡ",
	ian: "ㄧㄢ",
	in: "ㄧㄣ",
	iang: "ㄧㄤ",
	ing: "ㄧㄥ",
	u: "ㄨ",
	ua: "ㄨㄚ",
	uo: "ㄨㄛ",
	uai: "ㄨㄞ",
	ui: "ㄨㄟ",
	uan: "ㄨㄢ",
	un: "ㄨㄣ",
	uang: "ㄨㄤ",
	ong: "ㄨㄥ",
	ü: "ㄩ",
	üe: "ㄩㄝ",
	üan: "ㄩㄢ",
	ün: "ㄩㄣ",
	iong: "ㄩㄥ"
}, d = {
	yi: "i",
	ya: "ia",
	yo: "io",
	ye: "ie",
	yai: "iai",
	yao: "iao",
	you: "iu",
	yan: "ian",
	yin: "in",
	yang: "iang",
	ying: "ing",
	wu: "u",
	wa: "ua",
	wo: "uo",
	wai: "uai",
	wei: "ui",
	wan: "uan",
	wen: "un",
	wang: "uang",
	weng: "ong",
	yu: "ü",
	yue: "üe",
	yuan: "üan",
	yun: "ün",
	yong: "iong",
	r: "er"
}, f;
// src/fuzzy.js
function p(e, t, n = 2) {
	if (Math.abs(e.length - t.length) > n) return n + 1;
	let r = [], i = Array.from({ length: t.length + 1 }, (e, t) => t);
	for (let a = 1; a <= e.length; a++) {
		let o = [a], s = a;
		for (let n = 1; n <= t.length; n++) o[n] = Math.min(i[n] + 1, o[n - 1] + 1, i[n - 1] + (e[a - 1] === t[n - 1] ? 0 : 1)), a > 1 && n > 1 && e[a - 1] === t[n - 2] && e[a - 2] === t[n - 1] && (o[n] = Math.min(o[n], r[n - 2] + 1)), o[n] < s && (s = o[n]);
		if (s > n) return n + 1;
		r = i, i = o;
	}
	return i[t.length];
}
var m = (e) => e.replace(/([zcs])h/g, "$1").replace(/ng/g, "n").replace(/^l/, "n").replace(/v/g, "u");
function ee(e, t) {
	let n = e.split(" ").map(o), r = (e, i) => {
		if (e === n.length) return i === t.length;
		let a = n[e], o = 0;
		for (; o < a.length && a[o] === t[i + o];) o++;
		for (; o > 0; o--) if (r(e + 1, i + o)) return !0;
		return !1;
	};
	return n.length > 1 && r(0, 0);
}
// src/dict.js
var h = [
	{
		name: "CC-CEDICT",
		url: (e) => `https://cc-cedict.org/editor/editor.php?handler=QueryDictionary&querydictionary_search=${encodeURIComponent(e.t)}`
	},
	{
		name: "CC-Canto",
		url: (e) => `https://cantonese.org/search.php?q=${encodeURIComponent(e.t)}`
	},
	{
		name: "Wiktionary",
		url: (e) => `https://en.wiktionary.org/wiki/${encodeURIComponent(e.t)}#Chinese`
	},
	{
		name: "Taiwan Ministry of Education",
		url: (e) => `https://dict.revised.moe.edu.tw/search.jsp?md=1&word=${encodeURIComponent(e.t)}`
	},
	{
		name: "Wiktionary translations",
		url: (e) => `https://en.wiktionary.org/wiki/${encodeURIComponent((e.src === 4 ? e.d : e.more.find((e) => e[0] === 4)[1]).split("/")[0].replace(/ \([^(]*\)$/, "").replaceAll("／", "/"))}#English`
	},
	{
		name: "Unihan",
		url: (e) => `https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=${e.t.codePointAt(0).toString(16)}`
	}
], g = {
	sounds: {},
	words: [],
	by: /* @__PURE__ */ new Map(),
	uses: /* @__PURE__ */ new Map(),
	total: 1,
	chars: {},
	ex: [],
	simp: {},
	max: 1,
	english: {}
};
function _({ words: e, chars: t, examples: n, simp: r, sounds: i = {}, english: a = {} }) {
	g.sounds = i, g.english = a, g.words = e.map(([e, t, n, r, i, a, s, c, l = 0, u = "", d = []], f) => {
		let p = l ? Math.max(c / 100, .01) : c;
		return g.uses.set(t, Math.max(p, g.uses.get(t) ?? 0)), g.uses.set(e, Math.max(p, g.uses.get(e) ?? 0)), {
			i: f,
			t: e,
			s: t,
			p: n.replace(/([1-5])(?=[a-zü])/gi, "$1 "),
			d: r,
			hsk: i,
			q: a,
			pos: s,
			src: l,
			jy: u,
			more: d,
			py: o(n)
		};
	}), g.chars = t, g.simp = r, g.by = /* @__PURE__ */ new Map(), g.max = 1;
	for (let e of g.words) for (let t of /* @__PURE__ */ new Set([e.s, e.t])) {
		let n = g.by.get(t);
		n ? n.push(e) : g.by.set(t, [e]), t.length > g.max && (g.max = t.length);
	}
	for (let e of g.by.values()) e.sort((e, t) => x(e) - x(t));
	g.total = [...g.uses.values()].reduce((e, t) => e + t, 1), g.ex = n.map(([e, t, n, r]) => ({
		zh: e,
		en: t,
		id: n,
		yue: r,
		s: te(e)
	}));
}
var te = (e) => [...e].map((e) => g.simp[e] ?? e).join(""), v = (e) => g.chars[e]?.[4] ?? 0, y = /^(\([^)]*\) )?(surname|(old |archaic |Japanese |erhua |alternative |ancient )?(variant|form) of|used in|see |synonym of|short for|classifier for|only used in)/i, b = (e) => y.test(e.d) && e.more.every((e) => y.test(e[1]));
function x(e) {
	let t = e.src ? 0 : g.uses.get(e.s) || 0, n = e.q || Math.min(6e6 / t, 6e4 + e.s.length * 8e3 - Math.min(7e3, Math.min(...[...e.s].map(v)) * 4));
	return /^[A-Z]/.test(e.p) && (n += t > 1e3 ? 1e3 : 15e4), ne[e.s] && ne[e.s] !== e.p && (n += 1e3), b(e) && (n += 2e5), e.src && (n += 1e3), e.d || (n += 4e5), n;
}
var S = (e) => e.d.split("/").filter((e) => e && !e.startsWith("CL:")).map((e) => e.replaceAll("／", "/")), C = (e, t = 3) => (S(e).length ? S(e) : [e.d]).slice(0, t).join("; ").replace(/^$/, "Definition in Chinese").replace(/([\u3400-\u9fff]+)\|([\u3400-\u9fff]+)/g, "$2").replace(/([\u3400-\u9fff])\[[^\]]*\]/g, "$1"), w = (e) => t.test(e), ne = {
	着: "zhe5",
	行: "xing2",
	为: "wei4",
	教: "jiao4",
	觉: "jue2",
	重: "zhong4",
	数: "shu4",
	倒: "dao4",
	量: "liang4",
	看: "kan4",
	干: "gan4",
	更: "geng4",
	几: "ji3",
	号: "hao4",
	累: "lei4",
	背: "bei4",
	便宜: "pian2 yi5",
	告诉: "gao4 su5",
	东西: "dong1 xi5",
	地方: "di4 fang5"
}, T = (e) => g.by.get(e) ?? [], re = (e) => {
	let t = g.uses.get(e) || 1;
	return t < 1 && g.kind === "can" ? 500 : t;
};
function ie(e) {
	let n = e.length, r = new Float64Array(n + 1), i = new Uint8Array(n);
	for (let a = n - 1; a >= 0; a--) {
		r[a] = 1e400;
		let o = e.codePointAt(a) > 65535 ? 2 : 1;
		for (let s = o; s <= 12 && a + s <= n; s++) {
			let n = e.slice(a, a + s);
			if (s > o && !g.by.has(n)) {
				if (!t.test(n)) break;
				continue;
			}
			let c = Math.log(g.total / re(n)) + r[a + s];
			c < r[a] && (r[a] = c, i[a] = s);
		}
	}
	let a = [];
	for (let t = 0; t < n; t += i[t]) a.push(e.slice(t, t + i[t]));
	return a;
}
var ae = 200, E = (e) => e.sort((e, t) => e[0] - t[0]).slice(0, ae).map((e) => e[1]), D = (e) => Math.min(e.q || 6e4, e.hsk ? e.hsk * 1500 : 6e4, 6e6 / (g.uses.get(e.s) || 1), 6e4);
function O(e) {
	let t = s(e), n = t.map((e) => e[0]).join(""), r = n.replace(/v/g, "u"), i = [], a = !1, l = 1e400;
	if (!n) return {
		hits: [],
		aligned: a,
		best: l
	};
	let u = e.trim().split(/['’\s]+/).map((e) => s(e).length).reduce((e, t) => [...e, (e.at(-1) ?? 0) + t], []).slice(0, -1);
	for (let e of g.words) {
		if (!e.py.startsWith(n) && !(r !== n && e.py.startsWith(r))) continue;
		let s = c(e.p, t);
		if (!s) continue;
		a ||= s > 1, s === 3 && (l = Math.min(l, D(e)));
		let d = 0, f = u.length ? e.p.split(" ").map((e) => d += o(e).length) : [];
		i.push([x(e) + (3 - s) * 1e6 + (u.every((e) => f.includes(e)) ? 0 : 5e5), e]);
	}
	return {
		hits: E(i),
		aligned: a,
		best: l
	};
}
var oe = {
	built: "build",
	broke: "break",
	broken: "break",
	chose: "choose",
	chosen: "choose",
	caught: "catch",
	brought: "bring",
	began: "begin",
	begun: "begin",
	drew: "draw",
	drawn: "draw",
	drove: "drive",
	driven: "drive",
	fell: "fall",
	fallen: "fall",
	flew: "fly",
	flown: "fly",
	forgot: "forget",
	forgotten: "forget",
	fought: "fight",
	froze: "freeze",
	frozen: "freeze",
	grew: "grow",
	grown: "grow",
	held: "hold",
	hid: "hide",
	hidden: "hide",
	kept: "keep",
	led: "lead",
	paid: "pay",
	rode: "ride",
	sang: "sing",
	sung: "sing",
	sank: "sink",
	sent: "send",
	shook: "shake",
	shot: "shoot",
	spent: "spend",
	stole: "steal",
	stolen: "steal",
	stood: "stand",
	swam: "swim",
	threw: "throw",
	thrown: "throw",
	told: "tell",
	understood: "understand",
	woke: "wake",
	won: "win",
	wore: "wear",
	worn: "wear",
	children: "child",
	men: "man",
	women: "woman",
	feet: "foot",
	teeth: "tooth",
	mice: "mouse",
	went: "go",
	gone: "go",
	bought: "buy",
	ate: "eat",
	eaten: "eat",
	drank: "drink",
	slept: "sleep",
	wrote: "write",
	written: "write",
	spoke: "speak",
	spoken: "speak",
	saw: "see",
	seen: "see",
	gave: "give",
	took: "take",
	came: "come",
	ran: "run",
	sold: "sell",
	thought: "think",
	knew: "know",
	known: "know",
	said: "say",
	made: "make",
	met: "meet",
	lost: "lose",
	taught: "teach",
	better: "good",
	worse: "bad",
	wifi: "wi-fi",
	favourite: "favorite",
	theatre: "theater",
	centre: "center",
	metre: "meter",
	grey: "gray",
	tyre: "tire",
	aeroplane: "airplane",
	mum: "mom",
	fridge: "refrigerator",
	math: "mathematics",
	maths: "mathematics"
}, se = (e) => e.trim().replace(/[?!.]+$/, "").replace(/^(to|a|an|the) /, ""), k = {
	common: .233,
	table: 2,
	wordnet: .667,
	used: 3,
	outside: 4,
	later: .267
}, ce = /^\((?:[^)]*, )?(cantonese|hokkien|teochew|hakka|min|wu|shanghainese|gan|xiang|jin|sichuanese|dialectal|regional|taiwanese hokkien|hong kong cantonese|classical|literary|obsolete|archaic)\b/, le = (e) => (!g.kind || /cmn|zhu|twn/.test(g.kind)) && !e.q && (e.src === 1 || (e.reg ??= ce.test(A(e)[0]))), A = (e) => e.low ??= [e.d, ...e.more.map((e) => e[1])].map((e) => e.toLowerCase()), j = {
	of: null,
	at: null
};
function ue(e) {
	j.of !== g.words && (j = {
		of: g.words,
		at: /* @__PURE__ */ new Map()
	}, g.words.forEach((e, t) => {
		for (let n of A(e)) for (let e of n.match(/[a-z]+|[0-9]+/g) ?? []) {
			let n = j.at.get(e);
			n ? n[n.length - 1] !== t && n.push(t) : j.at.set(e, [t]);
		}
	}));
	let t = /* @__PURE__ */ new Set();
	for (let n of e) for (let e of (n.match(/[a-z]+|[0-9]+/g) ?? []).map((e) => j.at.get(e) ?? []).sort((e, t) => e.length - t.length)[0] ?? []) t.add(e);
	return [...t].sort((e, t) => e - t).map((e) => g.words[e]);
}
function M(e) {
	let t = e.toLowerCase().replace(/\s+/g, " ").replace(/^(to|a|an|the) /, "").replace(/[?!.]+$/, "").trim();
	if (!t || t.length < 2 && !"ai".includes(t)) return {
		hits: [],
		exact: !1,
		best: 1e400
	};
	let n = function(e) {
		let t = /* @__PURE__ */ new Set([e, oe[e]]);
		if (/ /.test(e) && t.add(e.replaceAll(" ", "")), /^[a-z ]{4,}$/.test(e)) {
			/[^su]s$/.test(e) ? t.add(e.slice(0, -1)) : /s$/.test(e) || t.add(e + "s"), /(s|x|z|ch|sh|o)es$/.test(e) && t.add(e.slice(0, -2)), /ies$/.test(e) && t.add(e.slice(0, -3) + "y"), /ves$/.test(e) && (t.add(e.slice(0, -3) + "f"), t.add(e.slice(0, -3) + "fe"));
			let n = /^(.*[aeiouy].*?)(ing|ed)$/.exec(e)?.[1];
			n?.length > 1 && (t.add(n), t.add(n + "e"), /([^aeiou])\1$/.test(n) && t.add(n.slice(0, -1))), /ied$/.test(e) && t.add(e.slice(0, -3) + "y"), /our/.test(e) && t.add(e.replace("our", "or"));
		}
		return t.delete(void 0), [...t];
	}(t), r = RegExp(`(^|[^a-z])(${n.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})($|[^a-z])`), i = [], a = function(e) {
		let t = /* @__PURE__ */ new Map();
		return t.sure = /* @__PURE__ */ new Set(), e.forEach((e, n) => {
			if (Object.hasOwn(g.english, e)) for (let r of g.english[e].split(" ")) {
				let [e, i, a, o] = r.split(","), s = (+i ? k.table / (1 + (i - 1) * .15) : 0) + (+a ? k.wordnet / a : 0) + k.used * Math.sqrt(o / 100) * (+i || +a ? 1 : .6) - (n ? .5 : 0);
				s > (t.get(e) ?? 0) && t.set(e, s), (+i || +a || o >= 20) && t.sure.add(e);
			}
		}), t;
	}(n), o = /* @__PURE__ */ new Set(), s = !1, c = 1e400, l = (e, t) => {
		let n = a.get(e.s) ?? 0;
		o.add(e.s), (t <= 1 || n > 2) && !b(e) && (s = !0, c = Math.min(c, D(e))), i.push([t + Math.log2(D(e)) * k.common - n + (b(e) ? 8 : 0) + (le(e) ? 2 : 0), e]);
	};
	for (let e of ue(n)) {
		let t = A(e);
		if (!t.some((e) => r.test(e))) continue;
		let i = 9;
		for (let e of t) e.split("/").forEach((e, t) => {
			if (!r.test(e)) return;
			let a = e.replace(/\s*\([^)]*\)/g, "").split(/[;,]/).map(se);
			n.forEach((e, n) => {
				i = Math.min(i, (a[0] === e ? 0 : a.includes(e) ? .7 : a.some((t) => t.startsWith(e + " ")) ? 1.5 : a.some((t) => t.endsWith(" " + e)) ? 2 : 5) + Math.min(t, 6) * k.later + (n ? .5 : 0));
			});
		});
		l(e, i);
	}
	for (let e of a.sure) !o.has(e) && T(e)[0] && l(T(e)[0], k.outside);
	return {
		hits: E(i),
		exact: s,
		best: c
	};
}
var de = {
	can: ["Cantonese", "Jyutping"],
	hok: ["Hokkien", "Pe̍h-ōe-jī"],
	teo: ["Teochew", "Peng’im"],
	hak: ["Hakka", "Pha̍k-fa-sṳ"],
	wuu: ["Shanghainese", "Wugniu"],
	cdo: ["Fuzhou", "Bàng-uâ-cê"],
	cpx: ["Puxian", "Pouseng Ping’ing"],
	gan: ["Gan", "Nanchang"],
	hsn: ["Xiang", "Changsha"],
	cjy: ["Jin", "Taiyuan"],
	tai: ["Taishanese", "Wiktionary spelling"],
	sic: ["Sichuanese", "Sichuanese Pinyin"],
	twn: ["Taiwan Mandarin", "Pinyin"]
}, et = (e, t) => (t === "can" ? e.jy : g.sounds[t]?.[e.i]) || "", tt = (e) => e.toLowerCase().normalize("NFD").replace(/ⁿ/g, "n").replace(/[^a-z0-9\u0300-\u036f]/g, ""), nt = (e) => e.replace(/[^a-z]/g, "");
function rt(e, t) {
	let n = tt(e), r = nt(n), i = n !== r, a = [], o = 1e400;
	if (!r) return {
		hits: a,
		aligned: !1,
		best: o
	};
	for (let e of g.words) {
		let s = 0, c = et(e, t);
		if (c) {
			for (let e of c.split(" / ")) {
				let t = tt(e), a = i ? t : nt(t), o = i ? n : r;
				a === o ? s = 3 : a.startsWith(o) && (s = Math.max(s, 1));
			}
			s && (s === 3 && (o = Math.min(o, D(e))), a.push([x(e) + (3 - s) * 1e6, e]));
		}
	}
	return {
		hits: E(a),
		aligned: o < 1e400,
		best: o
	};
}
function it(e) {
	let t = e.length > 7 ? 2 : 1, n = 1e400, r = "";
	if (e.length < 4 || !/^[a-z]+$/.test(e)) return r;
	for (let i in g.english) {
		let a = p(e, i, t);
		if (a > t) continue;
		let o = g.english[i].split(" ")[0].split(","), s = a * 12 + (i[0] === e[0] ? 0 : 6) + Math.log2(D(T(o[0])[0] ?? { s: "" })) - (+o[3] ? 5 : 0);
		s < n && (n = s, r = i);
	}
	return r;
}
function N(e) {
	let t = o(e.normalize("NFD").replace(/[\u0300-\u036f]/g, "")), n = m(t), r = [];
	if (t.length < 2) return r;
	for (let e of g.words) {
		let i = D(e);
		if (i > 4e4 || e.s.length > 6) continue;
		let a = ee(e.p, t) ? 1 : m(e.py) === n ? 2 : t.length > 4 && i < 15e3 && p(t, e.py, 1) === 1 ? 3 : 0;
		a && !b(e) && r.push([i * (a === 1 ? 1 : 1 + a * 2) + x(e) / 1e6, e]);
	}
	return E(r);
}
function at(e, t = "auto", r = "cmn") {
	let i = r in de && r !== "twn", c = n((/[\u3105-\u312f]/.test(e) ? function(e) {
		if (!f) {
			f = /* @__PURE__ */ new Map();
			for (let [e, t] of [["", ""], ...l]) for (let n of Object.keys(u)) {
				let r = e ? e + (/^[jqx]$/.test(e) ? n.replace("ü", "u") : n) : Object.keys(d).find((e) => d[e] === n && e !== "r") ?? n;
				f.set(t + u[n], r);
			}
			for (let e of [
				"zh",
				"ch",
				"sh",
				"r",
				"z",
				"c",
				"s"
			]) f.set(l.find((t) => t[0] === e)[1], e + "i");
		}
		let t = [], n = 0;
		for (; n < e.length;) {
			let r = e[n] === "˙";
			r && n++;
			let i = Math.min(3, e.length - n);
			for (; i && !f.has(e.slice(n, n + i));) i--;
			if (!i) {
				n++;
				continue;
			}
			let a = f.get(e.slice(n, n + i)), o = "ˊˇˋ˙".indexOf(e[n + i] || " ");
			n += i, t.push(a + (r ? 5 : o >= 0 ? o + 2 : "")), o >= 0 && n++;
		}
		return t.join(" ");
	}(e.trim()) : e).trim()).replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a]/g, (e) => e.normalize("NFKC"));
	if (!c) return {
		kind: "empty",
		hits: [],
		other: 0
	};
	if (w(c) && /[a-zü]/i.test(c)) {
		let e = E(g.words.filter((e) => function(e, t) {
			let n = t.replace(/\s/g, "").match(/[\u3400-\u9fff\u{20000}-\u{3ffff}]|[^\u3400-\u9fff\u{20000}-\u{3ffff}]+/gu) ?? [], r = e.p.split(" "), i = [...e.s], a = [...e.t];
			if (r.length !== i.length) return !1;
			let c = 0;
			for (let [e, t] of n.entries()) {
				if (t === i[c] || t === a[c]) {
					c++;
					continue;
				}
				let l = s(t), u = 0;
				if (!l.length) return !1;
				for (; u < l.length;) {
					if (c >= r.length) return !1;
					let t = o(r[c]), i = +(/[1-5]$/.exec(r[c])?.[0] ?? 0), a = 0;
					for (; a < t.length && u < l.length && l[u][0] === t[a];) {
						if (l[u][1] && l[u][1] !== i) return !1;
						a++, u++;
					}
					if (!a || a < t.length && (u < l.length || e < n.length - 1)) return !1;
					c++;
				}
			}
			return !0;
		}(e, c)).map((e) => [x(e), e]));
		if (e.length) return {
			kind: "han",
			hits: e,
			other: 0
		};
		let [, t, n] = /^([^a-z]+?)\s+([a-z ]+)$/i.exec(c) ?? [], r = n ? E(g.words.filter((e) => (e.s.includes(t) || e.t.includes(t)) && A(e).some((e) => e.includes(n.toLowerCase()))).map((e) => [x(e), e])) : [];
		if (r.length) return {
			kind: "han",
			hits: r,
			other: 0
		};
	}
	if (w(c) || /[*?＊？]/.test(c) && !/^[a-z' ]+\?$/i.test(c) || /^\d/.test(c) && g.by.has(c.toUpperCase())) return {
		kind: "han",
		hits: function(e) {
			if (/[*?＊？]/.test(e)) {
				let t = RegExp("^" + [...e].map((e) => "*＊".includes(e) ? ".*" : "?？".includes(e) ? "." : e.replace(/[\\^$.|+()[\]{}]/g, "\\$&")).join("") + "$", "u");
				return E(g.words.filter((e) => t.test(e.s) || t.test(e.t)).map((e) => [x(e), e]));
			}
			let t = [];
			for (let n of g.words) {
				let r = Math.max(n.s.indexOf(e), n.t.indexOf(e));
				r >= 0 && t.push([x(n) + (n.s === e || n.t === e ? 0 : r === 0 || n.s.startsWith(e) || n.t.startsWith(e) ? 1e6 : 2e6), n]);
			}
			return t.length ? E(t) : function(e) {
				let t = /* @__PURE__ */ new Set();
				for (let n of ie(e.slice(0, 200)).filter(w)) {
					t.add(n);
					for (let e = n.length - 1; e > 0; e--) for (let r = 0; r + e <= n.length; r++) g.by.has(n.slice(r, r + e)) && t.add(n.slice(r, r + e));
				}
				return [...t].flatMap((e) => T(e).slice(0, 2));
			}(e);
		}(c.replace(/\s/g, "")),
		other: 0
	};
	let m = i ? rt(c, r) : O(c), h = M(c), _ = s(c).some((e) => e[1]) || i && /[1-9]/.test(c);
	if (!m.hits.length && !h.hits.length && (m = i ? O(c) : rt(c, "can")), !m.hits.length && !h.exact && t === "auto") {
		let e = /\s/.test(c), t = e && N(c)[0], n = t && D(t) < 5e3 || !e && h.hits.length < 3 ? function(e) {
			let t = e.toLowerCase().trim(), n = N(t), r = n.length && ee(n[0].p, o(t)) ? "" : it(t);
			return r && !(n.length && D(n[0]) < 3e3 && p(t, r) > 1) ? {
				kind: "english",
				hits: M(r).hits,
				other: 0,
				fixed: r
			} : {
				kind: "pinyin",
				hits: n,
				other: 0,
				...n.length && { fixed: a(n[0].p) }
			};
		}(c) : e && !h.hits.length ? function(e) {
			let t = e.split(/\s+/).slice(0, 8), n = t.map(O), r = n.every((e) => e.best < 1e400), i = [], a = r ? [] : t.map((e) => {
				let t = M(e);
				if (!t.hits.length) {
					let t = it(e.toLowerCase());
					if (t) return i.push(t), M(t);
				}
				return i.push(e), t;
			});
			return {
				kind: r ? "pinyin" : "english",
				hits: [...new Set((r ? n : a).map((e) => e.hits[0]).filter(Boolean))],
				other: 0,
				loose: !0,
				...!r && i.join(" ") !== t.join(" ") && { fixed: i.join(" ") }
			};
		}(c) : null;
		if (n?.hits.length) return n;
	}
	if (t === "auto" && !_ && !i && m.hits.length && !h.exact && Math.min(...m.hits.slice(0, 9).map(D)) > 2e4) {
		let e = N(c).filter((e) => D(e) < 5e3).slice(0, 8);
		if (e.length) return {
			kind: "pinyin",
			hits: [.../* @__PURE__ */ new Set([...e, ...m.hits])],
			other: h.hits.length,
			fixed: a(e[0].p)
		};
	}
	let te = !m.hits.length || !_ && h.exact && (!m.aligned || m.best > h.best * 5), v = t === "auto" ? te ? "english" : "pinyin" : t, [y, b] = v === "pinyin" ? [m, h] : [h, m], S = y.hits, C = t === "auto" && !_ && h.exact && b.best < 3e3 && b.hits[0];
	return {
		kind: v,
		hits: C && S[0] !== C ? [
			S[0],
			C,
			...S.slice(1).filter((e) => e !== C)
		] : S,
		other: b.hits.length,
		...v === "english" && !h.exact && { loose: !0 }
	};
}
function ot(e, t = 24) {
	return E(g.words.filter((t) => t !== e && t.s !== e.s && t.s.length <= 5 && t.s.includes(e.s)).map((e) => [x(e), e])).slice(0, t);
}
var st = {
	氵: "water",
	亻: "person man",
	扌: "hand",
	讠: "speech",
	訁: "speech",
	艹: "grass plant",
	忄: "heart",
	钅: "metal gold",
	釒: "metal gold",
	纟: "silk",
	糹: "silk",
	饣: "food eat",
	飠: "food eat",
	犭: "dog animal",
	灬: "fire",
	刂: "knife",
	辶: "walk",
	宀: "roof",
	疒: "sickness",
	礻: "spirit",
	衤: "clothes",
	阝: "mound city",
	冫: "ice",
	彳: "step",
	囗: "enclosure",
	攵: "strike",
	木: "tree wood",
	日: "sun day",
	月: "moon flesh",
	口: "mouth",
	女: "woman",
	子: "child",
	土: "earth",
	山: "mountain",
	竹: "bamboo",
	"⺮": "bamboo",
	马: "horse",
	火: "fire",
	心: "heart",
	目: "eye",
	石: "stone",
	田: "field",
	贝: "shell money",
	车: "cart",
	门: "gate door",
	雨: "rain",
	足: "foot",
	𧾷: "foot",
	力: "power",
	大: "big",
	王: "king jade"
};
[..."氵亻扌讠艹忄钅纟饣犭灬刂辶宀疒衤木日月口女子土山马火心目石田贝车门雨力大王"].map((e) => [e, st[e].split(" ")[0]]);
// src/draw.js
var ct = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_", P = null;
function lt(e) {
	let t = [0];
	for (let n = 1; n < e.length; n++) t.push(t[n - 1] + Math.hypot(e[n][0] - e[n - 1][0], e[n][1] - e[n - 1][1]));
	let n = /* @__PURE__ */ new Float32Array(12), r = t[t.length - 1];
	for (let i = 0, a = 1; i < 6; i++) {
		let o = r * i / 5;
		for (; a < t.length - 1 && t[a] < o;) a++;
		let s = e[a - 1] ?? e[0], c = e[a] ?? s, l = (o - t[a - 1]) / (t[a] - t[a - 1] || 1) || 0;
		n[i * 2] = s[0] + (c[0] - s[0]) * l, n[i * 2 + 1] = s[1] + (c[1] - s[1]) * l;
	}
	return n;
}
function F(e) {
	let t = 1e9, n = 1e9, r = -1e9, i = -1e9;
	for (let a of e) for (let e = 0; e < a.length; e += 2) t = Math.min(t, a[e]), r = Math.max(r, a[e]), n = Math.min(n, a[e + 1]), i = Math.max(i, a[e + 1]);
	let a = Math.max(r - t, i - n) || 1, o = Math.max(r - t, a / 2.5), s = Math.max(i - n, a / 2.5), c = (t + r) / 2, l = (n + i) / 2;
	return e.map((e) => {
		let t = new Float32Array(e.length);
		for (let n = 0; n < e.length; n += 2) t[n] = (e[n] - c) / o, t[n + 1] = (e[n + 1] - l) / s;
		return t;
	});
}
function ut(e, t) {
	let n = 0, r = 0;
	for (let i = 0; i < 6; i++) {
		let a = e[i * 2], o = e[i * 2 + 1], s = 5 - i;
		n += Math.hypot(a - t[i * 2], o - t[i * 2 + 1]), r += Math.hypot(a - t[s * 2], o - t[s * 2 + 1]);
	}
	let i = (n) => Math.hypot(e[10] - e[0] - n * (t[10] - t[0]), e[11] - e[1] - n * (t[11] - t[1]));
	return Math.min(n / 6 + i(1) * .35, r / 6 + i(-1) * .35 + .08);
}
function dt(e, t) {
	let n = [];
	for (let r = 0; r < e.length; r++) for (let i = 0; i < t.length; i++) {
		let a = ut(e[r], t[i]);
		a < .84 && n.push([
			a,
			r,
			i
		]);
	}
	n.sort((e, t) => e[0] - t[0]);
	let r = /* @__PURE__ */ new Set(), i = /* @__PURE__ */ new Set(), a = 0;
	for (let [e, t, o] of n) !r.has(t) && !i.has(o) && (r.add(t), i.add(o), a += e);
	return (a + (e.length - r.size + t.length - i.size) * .42) / Math.max(e.length, t.length);
}
function en(e, t) {
	let n = 0;
	for (let r of e) {
		let e = 9;
		for (let n of t) {
			let t = Math.abs(r[0] - n[0]) + Math.abs(r[1] - n[1]) + Math.abs(r[10] - n[10]) + Math.abs(r[11] - n[11]);
			t < e && (e = t);
			let i = Math.abs(r[0] - n[10]) + Math.abs(r[1] - n[11]) + Math.abs(r[10] - n[0]) + Math.abs(r[11] - n[1]) + .2;
			i < e && (e = i);
		}
		n += e;
	}
	return n / e.length;
}
function tn(e, t = () => 0, n = 9) {
	if (!P || !e.length) return [];
	let r = F(e.map(lt)), i = r.length, a = [];
	for (let e of P) {
		let t = e.strokes.length;
		t < i - 2 || (t <= i + 3 && a.push([
			en(r, e.full ??= F(e.strokes)) + Math.abs(t - i) * .12,
			e.char,
			e.full,
			0
		]), t > i && a.push([
			en(r, (e.part ??= {})[i] ??= F(e.strokes.slice(0, i))) + .15,
			e.char,
			e.part[i],
			.04 + Math.min(.1, (t - i) * .012)
		]));
	}
	let o = /* @__PURE__ */ new Map();
	for (let [, e, n, i] of a.sort((e, t) => e[0] - t[0]).slice(0, 250)) {
		let a = dt(r, n) + i - Math.log10(1 + t(e)) * .012;
		a < (o.get(e) ?? 9) && o.set(e, a);
	}
	return [...o].sort((e, t) => e[1] - t[1]).slice(0, n).map((e) => e[0]);
}
function nn(e, t, n = 9) {
	let r = e.filter((e) => e[1] >= .5), i = e.filter((e) => e[1] < .5 && e[1] > .001), a = r.map((e) => e[0]);
	for (let e = 0; e < n; e++) a.push(t[e], i[e]?.[0]);
	return [...new Set(a)].filter(Boolean).slice(0, n);
}
// launch/lookup.js
var I = (e) => document.getElementById(e), L = I("q"), rn = I("entry"), R = I("hits"), z = I("status"), B = I("pad"), V = I("cands"), H = (e) => String(e).replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), an = (e) => i(e).map((e) => `<span class="t${e.tone}">${H(e.text)}</span>`).join(" "), e = (e) => {
	let t;
	return () => t ??= e().catch((e) => {
		throw t = null, e;
	});
}, sn = async (e) => {
	let t = await fetch(e);
	if (!t.ok) throw Error(e);
	return t.json();
}, U = e(async () => {
	let { words: e, freq: t, english: n } = await sn("words.json");
	_({
		words: e.map(([e, t, ...n]) => [
			e || t,
			t,
			...n
		]),
		chars: Object.fromEntries(Object.entries(t).map(([e, t]) => [e, [
			,
			,
			,
			,
			t
		]])),
		examples: [],
		simp: {},
		english: n
	});
	for (let t of e) t[11] && ln.set(`${t[1]}|${t[2]}`, t[11]);
}), cn = e(async () => {
	await U(), function(e) {
		let t = Object.fromEntries([...ct].map((e, t) => [e, t]));
		P = Object.entries(e).map(([e, n]) => ({
			char: e,
			strokes: n.map((e) => Float32Array.from(e, (e) => t[e]))
		}));
	}(await sn("app/data/shapes.json"));
}), ln = /* @__PURE__ */ new Map(), un = "This part did not load. Check your connection, or <a href=\"app/\">open the full version</a>.", W = [], G = 0;
function K(e) {
	G = e;
	let t = W[e], n = ln.get(`${t.s}|${t.p}`);
	rn.innerHTML = `<div class="word"><span class="han" lang="zh-Hans">${H(t.s)}</span>${t.t === t.s ? "" : `<span class="trad" lang="zh-Hant">${H(t.t)}</span>`}<span class="py">${an(t.p)}</span>${t.hsk ? `<span class="tag">HSK ${t.hsk}</span>` : ""}</div>
    <p class="defs">${H(C(t, 4))}</p><p class="from">${t.jy ? `Cantonese ${H(t.jy)} · ` : ""}<a href="${H(h[t.src].url(t))}" target="_blank" rel="noopener">${h[t.src].name}</a></p>${n ? `<p class="ex"><span lang="zh">${H(n[0])}</span>${H(n[1])}</p>` : ""}`, [...R.children].forEach((t, n) => t.setAttribute("aria-selected", n === e)), L.setAttribute("aria-activedescendant", `hit${e}`);
	let r = R.children[e];
	r && (R.scrollTop = Math.max(r.offsetTop + r.offsetHeight - R.clientHeight, Math.min(R.scrollTop, r.offsetTop)));
}
var q = 0;
async function J(e = "auto") {
	let t = L.value.trim(), n = ++q;
	if (!t) return;
	let r = setTimeout(() => {
		n === q && (z.textContent = "Loading words…");
	}, 150);
	try {
		await U();
	} catch {
		n === q && (z.innerHTML = un);
		return;
	} finally {
		clearTimeout(r);
	}
	if (n !== q) return;
	let i = at(t, e), a = i.kind === "pinyin" ? "english" : "pinyin";
	W = i.hits.filter((e) => S(e).length).slice(0, 30);
	let o = W.length;
	if (o && o < 6 && W.push(...ot(W[0], 12).filter((e) => !W.includes(e))), R.innerHTML = W.map((e, t) => `<div role="option" id="hit${t}" data-i="${t}"><span class="rh" lang="zh-Hans">${H(e.s)}</span><span class="py">${an(e.p)}</span><span class="gl">${H(C(e))}</span></div>`).join(""), z.textContent = o ? o === 30 ? "30 closest matches" : `${o} ${o === 1 ? "match" : "matches"}${i.fixed ? ` for “${i.fixed}”` : ""}${W.length > o ? `, then words with ${W[0].s}` : ""}` : "", i.other && z.insertAdjacentHTML("beforeend", ` <button type="button" data-mode="${a}">Show ${a === "english" ? "English" : "pinyin"} matches</button>`), W.length) return K(0);
	L.removeAttribute("aria-activedescendant"), rn.innerHTML = `<p class="none">No common word matches “${H(t.slice(0, 40))}”.</p><p class="defs">This page has the most common words. <a href="app/">The full version</a> has 339,000 entries.</p>`;
}
L.addEventListener("input", () => {
	Y.hidden || Q(!1), J();
}), L.addEventListener("focus", () => U().catch(() => {})), L.addEventListener("keydown", (e) => {
	if (e.isComposing || !W.length) return;
	let t = {
		ArrowDown: G + 1,
		ArrowUp: G - 1
	}[e.key];
	t !== void 0 && (e.preventDefault(), W[t] && K(t));
}), z.addEventListener("click", (e) => {
	let t = e.target.dataset.mode;
	t && (J(t), L.focus({ preventScroll: !0 }));
}), R.addEventListener("click", (e) => {
	let t = e.target.closest("[data-i]");
	t && W.length ? K(+t.dataset.i) : t && (L.value = t.dataset.q, J());
});
var Y = I("drawing"), dn = I("result"), er = I("draw"), tr = B.querySelector(".live"), X = [], Z = null, nr = (
// src/handwriting.js
function(e, t) {
	let n, r = 0, i = /* @__PURE__ */ new Map(), a = 0;
	return (o, s, c) => {
		let l = ++a, u = tn(o, s), d = o.length && setTimeout(() => l === a && c(u), 400);
		o.length || c([]), ((a) => new Promise((o) => {
			n || (n = e(), n.onmessage = ({ data: e }) => {
				i.get(e.id)?.(e.hits), i.delete(e.id);
			}, n.onerror = () => {
				i.forEach((e) => e([])), i.clear(), n = null;
			}), i.set(++r, o), n.postMessage({
				id: r,
				ink: a,
				base: t
			});
		}))(o).then((e) => {
			clearTimeout(d), l === a && o.length && c(nn(e, u));
		});
	};
})(() => new Worker("app/assets/ink.worker.js", { type: "module" }), new URL("app/data/", document.baseURI).href), rr = (e) => "M" + e.map((e) => e.join(" ")).join("L") + (e.length === 1 ? "l.1 0" : "");
async function Q(e) {
	if (Y.hidden = !e, dn.hidden = e, er.setAttribute("aria-pressed", e), !e) X = [], $();
	else {
		L.value = "", q++, z.textContent = "Loading characters…";
		try {
			await cn(), Y.hidden || $();
		} catch {
			Y.hidden || (z.innerHTML = un);
		}
	}
}
function $() {
	I("ink").innerHTML = X.map((e) => `<path d="${rr(e)}"/>`).join(""), I("undo").disabled = I("clear").disabled = !X.length, Y.hidden ? V.innerHTML = "" : nr(X, v, ir);
}
function ir(e) {
	Y.hidden || (V.innerHTML = e.map((e) => `<button type="button" lang="zh" data-c="${e}">${e}</button>`).join(""), z.textContent = e.length ? "Pick your character" : "Draw a character here");
}
var ar = (e) => {
	let t = B.getBoundingClientRect();
	return [(e.clientX - t.left) * 240 / t.width, (e.clientY - t.top) * 240 / t.height];
};
B.addEventListener("pointerdown", (e) => {
	e.button || Z || (B.setPointerCapture(e.pointerId), Z = [ar(e)], tr.setAttribute("d", rr(Z)));
}), B.addEventListener("pointermove", (e) => {
	if (Z) {
		for (let t of e.getCoalescedEvents?.() ?? [e]) Z.push(ar(t));
		tr.setAttribute("d", rr(Z));
	}
});
for (let e of ["pointerup", "pointercancel"]) B.addEventListener(e, () => {
	Z && (X.push(Z), Z = null, tr.setAttribute("d", ""), $());
});
I("undo").onclick = () => {
	X.pop(), $();
}, I("clear").onclick = () => {
	X = [], $();
}, er.onclick = () => Q(Y.hidden).catch(() => {}), V.onclick = (e) => {
	let t = e.target.dataset.c;
	t && (Q(!1), L.value = t, J(), L.focus({ preventScroll: !0 }));
}, document.body.dataset.start === "draw" && Q(!0), L.value && J();
