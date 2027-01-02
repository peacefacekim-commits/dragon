// 취합: 담당자마다 낸 파일을 순서대로 읽어 실시사항은 실시사항끼리, 예정사항은 예정사항끼리 <등록>·<보상> 아래에 이어 붙인다.
// HWP끼리는 원본 기록을 그대로 옮기고, HWPX가 섞이면 HWPX로 합친다.
const Merge = (() => {
'use strict';
const {records, unrecords, bodyOf, units, readCfb, writeCfb, readZip, unzip, rezip, writeZip, pipe} = typeof Saver !== 'undefined' ? Saver.raw : require('./save.js').raw;
const dv = d => new DataView(d.buffer, d.byteOffset, d.length), flat = s => s.replace(/[\s\u3000\u00a0]+/g, ''), LONG = /^([1-9]|1[1246789]|15|2[0-3])$/, EXT = /^([1-3]|1[124-8]|2[1-3])$/;
const SECTION = /^(secd|cold)$/, PAGEWORK = /^(secd|cold|head|foot|pgnp|pghd|nwno|pgct)$/, OTHER = t => Object.assign(Error(t), {other: true});

/* ── HWP ── */
const idOf = (a, b) => String.fromCharCode(b >> 8, b & 255, a >> 8, a & 255); // 본문에 적힌 개체 이름
function hwp(u){
  const file = readCfb(u), info = file.list.find(x => x.path === 'DocInfo'), rs = records(bodyOf(file.list, info)), secs = file.list.filter(x => /^BodyText\/Section\d+$/.test(x.path || '')).sort((a, b) => a.path.match(/\d+/)[0] - b.path.match(/\d+/)[0]), blocks = [];
  for (const f of secs) for (const r of records(bodyOf(file.list, f))){ if (r.tag === 69) continue; if (r.tag === 66 && !r.level) blocks.push({recs: []}); blocks.at(-1)?.recs.push({...r, data: r.data.slice()}); }
  for (const b of blocks) for (const r of b.recs) if (r.tag === 66) dv(r.data).setUint16(16, 0, true); // 줄 위치는 한글이 다시 잡는다
  const paras = rs.filter(r => r.tag === 25), d = {kind: 'hwp', file, info, rs, secs, blocks, auto: b => { const p = paras[dv(b.recs[0].data).getUint16(8, true)], k = p && dv(p.data).getUint32(0, true) >>> 23 & 3; return k === 1 || k === 2; }}; blocks.forEach(b => { b.d = d; read(b); }); return d;
}
function read(b){ // 글과 글자 자리
  const t = b.recs[1]?.tag === 67 ? units(b.recs[1].data) : []; b.pos = []; b.text = ''; let things = 0;
  for (let i = 0; i < t.length;){ const c = t[i], big = c < 32 && LONG.test(c); if (c >= 32 || c === 9 || c === 30 || c === 31 || c === 24){ b.text += c >= 32 ? String.fromCharCode(c) : c === 24 ? '-' : ' '; b.pos.push(c >= 32 ? i : -1); } if (big && EXT.test(c) && !PAGEWORK.test(idOf(t[i + 1], t[i + 2]))) things++; i += big ? 8 : 1; }
  b.full = b.recs.filter(r => r.tag === 67).map(r => units(r.data)).map(w => { let s = ''; for (let i = 0; i < w.length;){ const c = w[i]; if (c >= 32) s += String.fromCharCode(c); i += c < 32 && LONG.test(c) ? 8 : 1; } return s; }).join(' ').trim(); b.blank = !b.text.trim() && !things;
}
function rewrite(b, next, move){ // 문단 글을 바꾸고 글자 모양 자리를 옮긴다
  const h = dv(b.recs[0].data), last = h.getUint32(0, true) & 0x80000000, bytes = new Uint8Array(next.length * 2), w = dv(bytes); next.forEach((c, i) => w.setUint16(i * 2, c, true)); let mask = 0; for (let i = 0; i < next.length;){ const c = next[i]; if (c < 32 && c !== 13) mask |= 1 << c; i += c < 32 && LONG.test(c) ? 8 : 1; }
  if (next.length > 1) b.recs[1] = {...b.recs[1], data: bytes}; else b.recs.splice(1, 1); h.setUint32(0, (Math.max(1, next.length) | last) >>> 0, true); h.setUint32(4, mask >>> 0, true);
  for (const r of b.recs){ if (r.level !== 1) continue; const v = dv(r.data);
    if (r.tag === 68){ const m = new Map(); for (let p = 0; p + 8 <= r.data.length; p += 8) m.set(move(v.getUint32(p, true)), v.getUint32(p + 4, true)); const a = [...m].filter(([p]) => p < Math.max(1, next.length)).sort((x, y) => x[0] - y[0]); r.data = new Uint8Array(a.length * 8); const o = dv(r.data); a.forEach(([p, id], i) => { o.setUint32(i * 8, p, true); o.setUint32(i * 8 + 4, id, true); }); h.setUint16(12, a.length, true); }
    if (r.tag === 70) for (let p = 0; p + 12 <= r.data.length; p += 12) for (const k of [p, p + 4]) v.setUint32(k, move(v.getUint32(k, true)), true); }
  read(b);
}
function dropHwp(b, out, text){ // out에 맞는 개체를 뺀다. text면 글도 모두
  if (b.recs[1]?.tag !== 67) return; const t = units(b.recs[1].data), next = [], map = [], gone = new Set(); let nth = 0;
  for (let i = 0; i < t.length;){ const c = t[i], big = c < 32 && LONG.test(c), n = big ? 8 : 1, ext = big && EXT.test(c), id = ext && idOf(t[i + 1], t[i + 2]), off = ext ? out(id) : text && c !== 13; if (ext){ if (off) gone.add(nth); nth++; } for (let k = 0; k < n; k++){ map[i + k] = next.length; if (!off) next.push(t[i + k]); } i += n; }
  if (next.length === t.length) return; let k = -1, cut = false; b.recs = b.recs.filter((r, i) => { if (!i) return true; if (r.level <= 1) cut = r.tag === 71 && gone.has(++k); return !cut; }); rewrite(b, next, p => map[p] ?? next.length);
}
const HWP = {
  clone: b => { const c = {d: b.d, recs: b.recs.map(r => ({...r, data: r.data.slice()}))}; read(c); return c; },
  put(b, s, n, str){ const at = b.pos.slice(s, s + n); if (!at.length || at.some((p, i) => p < 0 || i && p !== at[i - 1] + 1)) return false; const t = units(b.recs[1].data), a = at[0], add = [...str].map(c => c.charCodeAt(0)); rewrite(b, [...t.slice(0, a), ...add, ...t.slice(a + n)], p => p <= a ? p : p >= a + n ? p + add.length - n : Math.min(p, a + add.length)); return true; },
  section: b => dropHwp(b, id => SECTION.test(id)), pagework: b => dropHwp(b, id => PAGEWORK.test(id)), holder(b){ const c = HWP.clone(b); dropHwp(c, id => !PAGEWORK.test(id), true); return c; },
  page(b, on){ b.recs[0].data[11] = on ? 4 : 0; },
  async build(docs, out){
    const base = docs[0], use = new Set(out.map(b => b.d)); if (base.secs.length > 1) throw OTHER('구역이 여러 개');
    const split = rs => { const c = rs.find(r => r.tag === 17).data, n = i => dv(c).getInt32(i * 4, true), L = {}; for (let t = 20; t <= 26; t++) L[t] = rs.filter(r => r.tag === t); const f = rs.filter(r => r.tag === 19); let k = 0; L[19] = Array.from({length: 7}, (_, l) => f.slice(k, k += n(1 + l))); return L; };
    const B = split(base.rs), known = new Map(), key = d => String.fromCharCode(...d), name = r => { const n = dv(r.data).getUint16(0, true); return key(r.data.subarray(2, 2 + n * 2)); };
    const into = (list, r) => { let m = known.get(list); if (!m){ m = new Map(); list.forEach((x, i) => { const k = key(x.data); if (!m.has(k)) m.set(k, i); }); known.set(list, m); } const k = key(r.data); if (!m.has(k)){ m.set(k, list.length); list.push(r); } return m.get(k); };
    const maps = new Map(); for (const d of docs.slice(1)){ if (!use.has(d)) continue; const L = split(d.rs), mine = out.filter(b => b.d === d), copy = (r, fix) => { const data = r.data.slice(); fix(dv(data), data); return {...r, data}; }, M = {};
      if (mine.some(b => b.recs.some(r => r.tag === 84 || r.tag === 85)) || d.rs.some(r => r.tag === 18) && L[20].some(r => r.data.length >= 36 && dv(r.data).getUint32(32, true) & 2)) throw OTHER('그림이 든 파일');
      M.font = L[19].map((g, l) => g.map(r => into(B[19][l], r))); M.border = L[20].map(r => into(B[20], r) + 1); M.tab = L[22].map(r => into(B[22], r)); const bd = (v, p) => { const x = v.getUint16(p, true); if (x) v.setUint16(p, M.border[x - 1] ?? 0, true); }; M.bd = bd;
      M.char = L[21].map(r => into(B[21], copy(r, (v, a) => { for (let l = 0; l < 7; l++) v.setUint16(l * 2, M.font[l][v.getUint16(l * 2, true)] ?? 0, true); if (a.length >= 70) bd(v, 68); })));
      const look = (v, p) => { const x = v.getUint32(p, true); if (x !== 0xFFFFFFFF) v.setUint32(p, M.char[x] ?? 0, true); };
      M.num = L[23].map(r => into(B[23], copy(r, (v, a) => { for (let i = 0, p = 0; i < 7 && p + 14 <= a.length; i++){ look(v, p + 8); p += 14 + v.getUint16(p + 12, true) * 2; } })) + 1); M.dot = L[24].map(r => into(B[24], copy(r, (v, a) => { if (a.length >= 12) look(v, 8); })) + 1);
      M.para = L[25].map(r => into(B[25], copy(r, v => { const k = v.getUint32(0, true) >>> 23 & 3, n = v.getUint16(30, true); v.setUint16(28, M.tab[v.getUint16(28, true)] ?? 0, true); if (n && k > 1) v.setUint16(30, (k === 2 ? M.num : M.dot)[n - 1] ?? 0, true); bd(v, 32); })));
      M.style = L[26].map(r => Math.max(0, B[26].findIndex(x => name(x) === name(r)))); maps.set(d, M); }
    let serial = 1, tail = null; const body = []; for (const b of out){ const M = maps.get(b.d), ctrl = [];
      for (const r of b.recs){ const v = dv(r.data); while (ctrl.length && ctrl.at(-1).level >= r.level) ctrl.pop(); if (r.tag === 71){ const id = String.fromCharCode(...r.data.subarray(0, 4)).split('').reverse().join(''); ctrl.push({level: r.level, id, cells: false}); if (/^(tbl |gso |eqed)$/.test(id) && r.data.length >= 40) v.setUint32(36, 0x52000000 + serial++, true); } // 같은 틀에서 나온 표는 번호가 겹칠 수 있어 새로 매긴다
        const c = ctrl.at(-1); if (r.tag === 77 && c) c.cells = true; if (M){
          if (r.tag === 66){ v.setUint16(8, M.para[v.getUint16(8, true)] ?? 0, true); r.data[10] = M.style[r.data[10]] ?? 0; }
          if (r.tag === 68) for (let p = 0; p + 8 <= r.data.length; p += 8) v.setUint32(p + 4, M.char[v.getUint32(p + 4, true)] ?? 0, true);
          if (r.tag === 77){ let p = 18 + v.getUint16(4, true) * 2; if (p + 2 <= r.data.length) M.bd(v, p); if (p + 4 <= r.data.length) for (let n = v.getUint16(p + 2, true), q = p + 4; n-- && q + 10 <= r.data.length; q += 10) M.bd(v, q + 8); }
          if (r.tag === 72 && c?.id === 'tbl ' && c.cells && r.level === c.level + 1 && r.data.length >= 34) M.bd(v, 32); }
        body.push(r); }
      const h = dv(b.recs[0].data); h.setUint32(0, h.getUint32(0, true) & 0x7FFFFFFF, true); tail = h; }
    tail.setUint32(0, (tail.getUint32(0, true) | 0x80000000) >>> 0, true); // 마지막 문단 표시
    const head = base.rs.filter(r => r.tag < 19).map(r => ({...r, data: r.data.slice()})), cv = dv(head.find(r => r.tag === 17).data); B[19].forEach((g, l) => cv.setInt32(4 + l * 4, g.length, true)); for (let t = 20; t <= 26; t++) cv.setInt32((t - 12) * 4, B[t].length, true);
    const all = [...head, ...B[19].flat()]; for (let t = 20; t <= 26; t++) all.push(...B[t]); all.push(...base.rs.filter(r => r.tag > 26));
    const packed = base.file.list.find(x => x.path === 'FileHeader').data[36] & 1, pack = async b => packed ? pipe(b, new CompressionStream('deflate-raw')) : b; base.info.data = await pack(unrecords(all)); base.secs[0].data = await pack(unrecords(body)); return writeCfb(base.file);
  }};

/* ── HWPX ── */
const kids = (e, n) => [...e.children].filter(c => c.localName === n), all = (e, n) => [...e.getElementsByTagNameNS('*', n)], WORK = /^(colPr|header|footer|pageNum|pageHiding|newNum|pageNumCtrl)$/;
async function hwpx(u){
  const zip = readZip(u), parse = async f => { const dom = new DOMParser().parseFromString(new TextDecoder().decode(await unzip(f)), 'application/xml'); if (dom.getElementsByTagName('parsererror').length) throw Error('손상된 문서'); return {f, dom}; };
  const head = await parse(zip.find(f => f.name === 'Contents/header.xml')), secs = []; for (const f of zip.filter(f => /^Contents\/section\d+\.xml$/.test(f.name)).sort((a, b) => a.name.match(/\d+/)[0] - b.name.match(/\d+/)[0])) secs.push(await parse(f)); const hpf = zip.find(f => f.name === 'Contents/content.hpf');
  const d = {kind: 'hwpx', zip, head, secs, pack: hpf && await parse(hpf)}; const auto = new Set([...head.dom.getElementsByTagNameNS('*', 'paraPr')].filter(p => kids(p, 'heading').some(h => /^(NUMBER|OUTLINE)$/.test(h.getAttribute('type')))).map(p => p.getAttribute('id'))); d.auto = b => auto.has(b.el.getAttribute('paraPrIDRef')); d.blocks = secs.flatMap(s => kids(s.dom.documentElement, 'p')).map(el => { for (const l of all(el, 'linesegarray')) l.remove(); const b = {d, el}; readX(b); return b; }); return d;
}
const texts = el => kids(el, 'run').flatMap(r => kids(r, 't')).flatMap(t => [...t.childNodes]);
function readX(b){ b.text = ''; b.nodes = []; for (const n of texts(b.el)) if (n.nodeType === 3) for (let i = 0; i < n.data.length; i++){ b.text += n.data[i]; b.nodes.push([n, i]); } else if (n.nodeType === 1 && /^(tab|nbSpace|fwSpace|lineBreak)$/.test(n.localName)){ b.text += ' '; b.nodes.push(null); }
  b.full = all(b.el, 't').map(t => t.textContent).join(' ').trim(); b.blank = !b.text.trim() && !kids(b.el, 'run').some(r => [...r.children].some(c => !/^(t|secPr)$/.test(c.localName) && !(c.localName === 'ctrl' && WORK.test(c.firstElementChild?.localName)))); }
const dropX = (b, re) => { for (const r of kids(b.el, 'run')) for (const c of [...r.children]) if (c.localName === 'secPr' || c.localName === 'ctrl' && re.test(c.firstElementChild?.localName)) c.remove(); readX(b); };
const HWPX = {
  clone: b => { const c = {d: b.d, el: b.el.cloneNode(true)}; readX(c); return c; },
  put(b, s, n, str){ const at = b.nodes.slice(s, s + n); if (!at.length || at.includes(null)) return false; at.slice(1).reverse().forEach(([t, i]) => { t.data = t.data.slice(0, i) + t.data.slice(i + 1); }); const [t, i] = at[0]; t.data = t.data.slice(0, i) + str + t.data.slice(i + 1); readX(b); return true; },
  section: b => dropX(b, /^colPr$/), pagework: b => dropX(b, WORK), holder(b){ const c = HWPX.clone(b); for (const r of kids(c.el, 'run')) for (const x of [...r.children]) if (x.localName !== 'secPr' && !(x.localName === 'ctrl' && WORK.test(x.firstElementChild?.localName))) x.remove(); readX(c); return c; },
  page(b, on){ b.el.setAttribute('pageBreak', on ? 1 : 0); b.el.setAttribute('columnBreak', 0); },
  async build(docs, out){
    const base = docs[0], H = base.head.dom, root = base.secs[0].dom.documentElement, str = e => new XMLSerializer().serializeToString(e), bare = e => { const c = e.cloneNode(true); c.removeAttribute('id'); return str(c); }, save = (f, dom) => rezip(f, new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>' + str(dom.documentElement)));
    const LANG = ['hangul', 'latin', 'hanja', 'japanese', 'other', 'symbol', 'user'], known = new Map(), into = (box, e) => { let m = known.get(box); if (!m){ m = {ids: new Map(), top: -1}; for (const x of box.children){ const k = bare(x); if (!m.ids.has(k)) m.ids.set(k, x.getAttribute('id')); m.top = Math.max(m.top, +x.getAttribute('id') || 0); } known.set(box, m); } const k = bare(e); if (!m.ids.has(k)){ const id = String(++m.top), c = H.importNode(e, true); c.setAttribute('id', id); box.append(c); m.ids.set(k, id); box.setAttribute(box.localName === 'fontface' ? 'fontCnt' : 'itemCnt', box.children.length); } return m.ids.get(k); };
    const boxOf = (dom, n) => all(dom, n)[0], need = (n, before) => { let b = boxOf(H, n); if (!b){ const list = boxOf(H, 'refList') || H.documentElement; b = H.createElementNS(list.namespaceURI, 'hh:' + n); b.setAttribute('itemCnt', 0); list.insertBefore(b, boxOf(H, before)); } return b; }, use = new Set(out.map(b => b.d)); let pic = 0;
    for (const d of docs.slice(1)){ if (!use.has(d)) continue; const D = d.head.dom, M = {}, bins = new Map(), swap = (e, a, m) => { const v = e.getAttribute(a); if (v !== null && m.has(v)) e.setAttribute(a, m.get(v)); }, every = e => [e, ...e.getElementsByTagName('*')];
      const bin = async id => { if (bins.has(id)) return; const it = d.pack && all(d.pack.dom, 'item').find(x => x.getAttribute('id') === id), href = it?.getAttribute('href').replace(/^\//, ''), f = it && d.zip.find(x => x.name === href || x.name === 'Contents/' + href); if (!f || !base.pack) return; let nid; do nid = 'merged' + ++pic; while (all(base.pack.dom, 'item').some(x => x.getAttribute('id') === nid)); const nh = 'BinData/' + nid + (/\.[^.\/]+$/.exec(href) || [''])[0], data = await unzip(f);
        const item = base.pack.dom.importNode(it, true); item.setAttribute('id', nid); item.setAttribute('href', nh); all(base.pack.dom, 'manifest')[0].append(item); const nb = new TextEncoder().encode(nh), cen = new Uint8Array(46 + nb.length); cen.set(f.central.subarray(0, 46)); cen.set(nb, 46); const w = dv(cen); w.setUint16(28, nb.length, true); w.setUint16(30, 0, true); w.setUint16(32, 0, true); const g = {name: nh, central: cen, raw: f.raw}; await rezip(g, data); base.zip.push(g); bins.set(id, nid); };
      const mine = out.filter(b => b.d === d); for (const e of [...all(D, 'borderFill'), ...mine.map(b => b.el)]) for (const x of every(e)){ const id = x.getAttribute('binaryItemIDRef'); if (id) await bin(id); }
      const take = (n, tag, box, fix) => { const m = new Map(), src = boxOf(D, n); if (!src) return m; for (const e of kids(src, tag)){ const c = e.cloneNode(true); for (const x of every(c)) fix(x); m.set(e.getAttribute('id'), into(need(n, box), c)); } return m; };
      M.font = new Map(all(D, 'fontface').map(g => { const to = all(H, 'fontface').find(x => x.getAttribute('lang') === g.getAttribute('lang')); return [g.getAttribute('lang').toLowerCase(), new Map(to ? kids(g, 'font').map(f => [f.getAttribute('id'), into(to, f)]) : [])]; }));
      M.border = take('borderFills', 'borderFill', 'charProperties', x => swap(x, 'binaryItemIDRef', bins)); const bd = x => swap(x, 'borderFillIDRef', M.border);
      M.char = take('charProperties', 'charPr', 'tabProperties', x => { bd(x); if (x.localName === 'fontRef') for (const l of LANG) if (M.font.has(l)) swap(x, l, M.font.get(l)); }); M.tab = take('tabProperties', 'tabPr', 'numberings', () => {}); const ch = x => swap(x, 'charPrIDRef', M.char);
      M.num = take('numberings', 'numbering', 'bullets', ch); M.dot = take('bullets', 'bullet', 'paraProperties', ch); M.para = take('paraProperties', 'paraPr', 'styles', x => { bd(x); swap(x, 'tabPrIDRef', M.tab); if (x.localName === 'heading') swap(x, 'idRef', x.getAttribute('type') === 'BULLET' ? M.dot : x.getAttribute('type') === 'NUMBER' ? M.num : new Map()); });
      const st = new Map(all(H, 'style').map(s => [s.getAttribute('name'), s.getAttribute('id')])); M.style = new Map(all(D, 'style').map(s => [s.getAttribute('id'), st.get(s.getAttribute('name')) || '0']));
      for (const b of mine) for (const x of every(b.el)){ bd(x); ch(x); swap(x, 'paraPrIDRef', M.para); swap(x, 'styleIDRef', M.style); swap(x, 'binaryItemIDRef', bins); } }
    for (const e of kids(root, 'p')) e.remove(); let n = 0, z = 0; for (const b of out){ const e = b.el.ownerDocument === root.ownerDocument ? b.el : root.ownerDocument.importNode(b.el, true); e.setAttribute('id', n++); for (const t of [...all(e, 'tbl'), ...all(e, 'pic'), ...all(e, 'rect')]) if (t.hasAttribute('id')) t.setAttribute('id', 1375731712 + z++); root.append(e); }
    const gone = base.secs.slice(1).map(s => s.f.name); if (gone.length){ base.zip = base.zip.filter(f => !gone.includes(f.name)); H.documentElement.setAttribute('secCnt', '1'); if (base.pack) for (const it of all(base.pack.dom, 'item')) if (gone.includes(it.getAttribute('href').replace(/^\//, ''))){ for (const r of all(base.pack.dom, 'itemref')) if (r.getAttribute('idref') === it.getAttribute('id')) r.remove(); it.remove(); }
      const rdf = base.zip.find(f => f.name === 'META-INF/container.rdf'); if (rdf){ const r = new DOMParser().parseFromString(new TextDecoder().decode(await unzip(rdf)), 'application/xml'); for (const e of [...r.documentElement.children]) if ([e, ...e.children].some(x => gone.includes(x.getAttribute('rdf:about') || x.getAttribute('rdf:resource')))) e.remove(); await save(rdf, r); } }
    await save(base.head.f, H); await save(base.secs[0].f, root.ownerDocument); if (base.pack) await save(base.pack.f, base.pack.dom); return writeZip(base.zip);
  }};
const open = async u => u[0] === 0xD0 ? hwp(u) : hwpx(u);

/* ── 나누기: 팀 → 실시·예정 → 담당 업무 ── */
const ITEM = /^[\s\u3000\u00a0]*([\d０-９]{1,2})\s*[.．](?![\d０-９])/, TEAM = /^【(.{1,20})】$/, AREA = /^[<〈《≪\[［〔](.{1,20})[>〉》≫\]］〕]$/, KNOWN = ['등록', '보상'];
// 실시사항·예정사항 제목. 금주 실적, 차주 계획, 지난주 한 일처럼 적은 것도 알아본다. ○ - 1. 뒤에 적은 것은 본문의 소제목일 수 있어 분명한 제목이 없는 파일에서만 제목으로 본다(weak)
const WHEN = '(?:주요|주간|금주|전주|차주|지난주|이번주|다음주|내주|금회|향후|업무|추진|\\d{1,2}월|제?\\d{1,2}주차?|및)*', FREE = [['예정', RegExp(`^${WHEN}(?:예정|계획|할일)(?:사항|업무|계획|내용)?$`)], ['실시', RegExp(`^${WHEN}(?:실시|실적|한일|처리|추진|결과)(?:사항|업무|실적|내용|결과)?$`)]], PLAIN = RegExp(`^${WHEN}(실시|예정)(?:사항|업무|내용)$`);
function chapterOf(t){ // → {v, weak}
  let s = t.replace(/[(（][^()（）]*[)）]$/, '').replace(/[:：]$/, ''), strong = false, weak = false, roman = false, m; if (m = /^[【<〈《≪\[［〔\-–―─=*]+(.+?)[】>〉》≫\]］〕\-–―─=*]+$/.exec(s)){ s = m[1]; strong = true; } if (m = /^(?:[Ⅰ-Ⅻ]|[IVX]{1,4}(?=[.\s]|[가-힣]))[.．)]?/.exec(s)){ s = s.slice(m[0].length); strong = roman = true; } else if (m = /^[□■◆◇▣◎▶]/.exec(s)){ s = s.slice(1); strong = true; } else if (m = /^(?:\d{1,2}[.．)]|[가-하][.)]|[○◯◦ㅇ\-–·①-⑳])/.exec(s)){ s = s.slice(m[0].length); weak = true; }
  if (m = PLAIN.exec(s)) return {v: m[1], weak}; if (strong) for (const [v, re] of FREE) if (re.test(s)) return {v, weak: !roman}; return null;
}
const areaKey = (v, known) => { const k = v.replace(/(업무|담당|분야|파트|팀)?\d*$/, ''); return k && known.has(k) ? k : v; }; // <등록팀>, <등록 2>는 <등록>과 같은 업무로 본다
function headOf(b, known = new Set(KNOWN), weakOk = false){
  const t = flat(b.text); let m; if (!t || t.length > 30) return null; const c = chapterOf(t); if (c && (!c.weak || weakOk)) return {k: 'chapter', v: c.v}; if (m = TEAM.exec(t)) return !/[팀과]$/.test(m[1]) && known.has(areaKey(m[1], known)) ? {k: 'area', v: areaKey(m[1], known)} : {k: 'team', v: m[1]};
  if (/^[Ⅰ-Ⅻ][.．]?./.test(t)) return {k: 'chapter', v: t.replace(/^[Ⅰ-Ⅻ][.．]?/, '')}; if (m = AREA.exec(t)) return {k: 'area', v: areaKey(m[1], known)}; if ((m = /^(?:[□■◆◇▣◎▶]|[(（])?([^()（）]{1,12}?)(?:[)）]|[:：])?$/.exec(t)) && !/\d$/.test(m[1]) && known.has(areaKey(m[1], known))) return {k: 'area', v: areaKey(m[1], known)}; return null;
}
const SURE = new Set(KNOWN.map(k => `<${k}>`));
// 본문 속 <추진계획>, [붙임], (보상)은 업무 제목이 아니다 → 장 제목 바로 뒤이거나 바로 뒤에 항목 번호가 오는 것만 업무 제목으로 본다
const startsArea = (d, i) => {
  const L = d.blocks, t = flat(L[i].text).replace(/^[〈《≪]/, '<').replace(/[〉》≫]$/, '>'); if (SURE.has(t)) return true; let a = i - 1, b = i + 1; while (L[a]?.blank) a--; while (L[b]?.blank) b++; const c = L[a] && flat(L[a].text); if (c && c.length <= 30 && (TEAM.test(c) || chapterOf(c) && !chapterOf(c).weak)) return true;
  d.dotted ??= L.some(x => ITEM.test(x.text)); return !!L[b] && (d.dotted ? ITEM.test(L[b].text) : MARKS.some(re => re.test(L[b].text)));
};
const areasIn = d => d.blocks.flatMap((b, i) => { const t = flat(b.text), m = t.length <= 30 && !chapterOf(t) && AREA.exec(t); return m && startsArea(d, i) ? [m[1]] : []; }).filter((x, i, a) => a.indexOf(x) === i);
function parse(d, name, others = []){ // others: 다른 파일에서 본 담당 업무 → {front, chunks: [{team, ch, area, blocks}], heads}
  const r = {name, d, front: [], chunks: [], heads: [], loose: false}; let team = '', ch = null, area = '', chunk = null, last = null; const known = new Set([...KNOWN, ...others, ...areasIn(d)]); for (const k of [...known]) if (areaKey(k, new Set([...known].filter(x => x !== k))) !== k) known.delete(k);
  const weakOk = !d.blocks.some(b => { const t = flat(b.text), c = t.length <= 30 && chapterOf(t); return c && !c.weak; });
  const at = () => chunk ??= (() => { let c = r.chunks.find(c => c.team === team && c.ch === ch && c.area === area); if (!c) r.chunks.push(c = {team, ch, area, blocks: []}); return c; })();
  for (const [i, b] of d.blocks.entries()){ let h = headOf(b, known, weakOk); if (h?.k === 'area' && !startsArea(d, i)) h = null;
    if (h){ if (h.k === 'team'){ team = h.v; ch = null; area = ''; } else if (h.k === 'chapter'){ ch = h.v; area = ''; } else { ch ??= (r.loose = true, '실시'); area = h.v; } chunk = null; r.heads.push(last = {...h, team, ch, area, b, gap: null}); if (h.k !== 'team') at(); continue; }
    if (ch === null){ if (b.blank){ if (last) last.gap ??= b; else r.front.push(b); continue; } if (/^[\s\u3000]*(\d{1,2}[.)]|[○◯◦ㅇ□■※\-–·])/.test(b.text)){ ch = '실시'; r.loose = true; } else { r.front.push(b); continue; } }
    const c = at(); if (b.blank && !c.blocks.length){ c.lead ??= b; if (last) last.gap ??= b; } else c.blocks.push(b); }
  for (const c of r.chunks) while (c.blocks.at(-1)?.blank) c.blocks.pop();
  r.auto = d.blocks.filter(b => !b.blank && b.d.auto(b)).length; r.areas = [...new Set(r.chunks.filter(c => c.area && c.blocks.length).map(c => c.area))]; return r;
}
const MARKS = [/^[\s\u3000\u00a0]*(\d{1,2}\))/, /^[\s\u3000\u00a0]*([①-⑳])/, /^[\s\u3000\u00a0]*([(（]\d{1,2}[)）])/, /^[\s\u3000\u00a0]*([가나다라마바사아자차카타파하]\.)/, /^[\s\u3000\u00a0]*([□■])/]; // 1. 대신 쓴 항목 번호
const markOf = blocks => blocks.some(b => ITEM.test(b.text)) ? ITEM : MARKS.find(re => re.test(blocks.find(b => !b.blank)?.text || '')) || null;
const itemsOf = blocks => { const out = [], re = markOf(blocks); for (const b of blocks){ if (re?.test(b.text) || !out.length) out.push([]); out.at(-1).push(b); } out.re = re; return out; }, titleKey = b => flat(b.full).replace(/^([□■①-⑳]|[(（]?[\d０-９]+[.．)）]|[가-하]\.)/, '').replace(/[\d,.]+/g, '#'), bodyText = x => flat(x.filter(b => !b.blank).map(b => b.full).join('|')).replace(/^([□■①-⑳]|[(（]?[\d０-９]+[.．)）]|[가-하]\.)/, ''), nameOf = b => b.text.replace(/[\s\u3000]+/g, ' ').trim();
const titled = parts => parts.find(p => p.front.some(b => !b.blank)) || parts[0]; // 문서 제목(보상과 등)이 있는 첫 파일
function plan(parts, {area = [], newPage = true, pick = {}} = {}){ // parts: parse한 것들. area: 따로 고른 담당 업무, pick: 제목이 같은 항목 가운데 쓸 파일 → {groups, lost, same, alike, bare}
  const firstTeam = parts.flatMap(p => p.heads.filter(h => h.k === 'team')).map(h => h.v)[0] || '', G = [], areas = new Map(), lost = [], same = [], alike = [], bare = [], teams = [];
  const rank = {실시: 0, 예정: 1};
  parts.forEach((p, i) => { for (const c of p.chunks){ const team = c.team || firstTeam, own = (p.areas.length < 2 && area[i]) || c.area || (p.areas.length === 1 ? p.areas[0] : ''); if (!teams.includes(team)) teams.push(team); const ak = team + '|'; if (!areas.has(ak)) areas.set(ak, []); if (!c.blocks.length && !c.area) { if (!G.some(g => g.team === team && g.ch === c.ch)) G.push({team, ch: c.ch, area: null, parts: []}); continue; } if (!areas.get(ak).includes(own)) areas.get(ak).push(own);
      let g = G.find(g => g.team === team && g.ch === c.ch && g.area === own); if (!g) G.push(g = {team, ch: c.ch, area: own, parts: []}); if (!c.blocks.length) continue; const list = itemsOf(c.blocks), items = list.filter(x => { const t = bodyText(x), old = g.parts.find(q => q.i !== i && q.items.some(y => bodyText(y) === t)); if (old){ same.push({name: nameOf(x[0]), a: parts[old.i].name, b: p.name}); return false; } const u = titleKey(x[0]), near = list.re?.test(x[0].text) && g.parts.find(q => q.i !== i && q.items.some(y => titleKey(y[0]) === u)); if (!near) return true;
        const key = [team, c.ch, own, u].join('|'), k = pick[key]; let o = alike.find(o => o.key === key); if (!o) alike.push(o = {key, name: nameOf(x[0]), files: [near.i]}); if (!o.files.includes(i)) o.files.push(i); if (k === undefined) return true; if (k === i){ const at = near.items.findIndex(y => titleKey(y[0]) === u); near.items[at] = x; } return false; }); // 고른 파일의 것을 처음 자리에 넣는다
      if (!list.re) bare.push({name: p.name, text: nameOf(c.blocks.find(b => !b.blank)), where: `${c.ch}${own ? ` <${own}>` : ''}`}); items.re = list.re;
      const was = g.parts.find(q => q.i === i); if (was) was.items.push(...items); else if (items.length) g.parts.push({i, items, lead: c.lead}); }
    if (p !== titled(parts)) for (const b of p.front) if (!b.blank && !titled(parts).front.some(x => flat(x.full) === flat(b.full))) lost.push({name: p.name, text: b.full.replace(/\s+/g, ' ').trim() || '(그림·도형)'}); });
  const chapters = [...new Set(G.map(g => g.ch))].sort((a, b) => a in rank && b in rank ? rank[a] - rank[b] : 0), order = g => [teams.indexOf(g.team), chapters.indexOf(g.ch), g.area === null ? -1 : areas.get(g.team + '|').indexOf(g.area)];
  G.sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }); return {groups: G, lost, same, alike, bare, newPage, auto: parts.filter(p => p.auto).map(p => p.name), loose: parts.filter(p => p.loose).map(p => p.name), nowhere: G.filter(g => g.area === '' && g.parts.length && G.some(x => x.area)).flatMap(g => g.parts.map(q => parts[q.i].name))};
}
async function build(parts, o){ // → {bytes, renum}
  const p = plan(parts, o), kind = parts[0].d.kind, X = kind === 'hwp' ? HWP : HWPX, heads = parts.flatMap(q => q.heads), out = [], used = new Set(), docs = parts.map(q => q.d); let renum = 0, marks = 0;
  const neat = (test, re) => heads.find(h => test(h) && re.test(flat(h.b.text))) || heads.find(test); // 담당자마다 제목을 달리 적었으면 Ⅰ. 실시사항, <등록>처럼 적은 것을 쓴다
  const gapAny = [...heads.map(h => h.gap), ...parts.flatMap(q => q.chunks.map(c => c.lead)), ...docs.flatMap(d => d.blocks.filter(b => b.blank))].find(Boolean);
  const put = (b, page) => { const c = used.has(b) ? X.clone(b) : b; used.add(b); if (page !== undefined) X.page(c, page); out.push(c); return c; }, blank = b => { const s = b || gapAny; if (s && out.length && !out.at(-1).blank){ const c = X.clone(s); X.pagework(c); X.page(c, false); out.push(c); } };
  for (const b of titled(parts).front) put(b); while (out.length > 1 && out.at(-1).blank && out.at(-2).blank) out.pop();
  const change = (b, from, to) => { const i = b.text.indexOf(from); if (i >= 0) X.put(b, i, from.length, to); };
  let team = null, ch = null, chapterNo = 0, areaNo = 0;
  for (const g of p.groups){ let page = false;
    if (g.team !== team){ team = g.team; ch = null; chapterNo = 0; const h = heads.find(h => h.k === 'team' && h.v === team); if (h){ const first = !heads.some(h => used.has(h.b)); if (!first && !p.newPage) blank(); put(h.b, !first && p.newPage); blank(h.gap); } }
    if (g.ch !== ch){ ch = g.ch; areaNo = 0; page = p.newPage && chapterNo++ > 0; let h = neat(h => h.k === 'chapter' && h.v === ch && (h.team || team) === team, /^[Ⅰ-Ⅻ]\.(실시|예정)사항/) || neat(h => h.k === 'chapter' && h.v === ch, /^Ⅰ/), made = null; if (!h && ch === '실시' && (made = heads.find(h => h.k === 'chapter' && h.v === '예정'))) h = made; if (h){ if (!page) blank(); const b = made ? X.clone(h.b) : h.b; if (made){ change(b, '예정', '실시'); change(b, 'Ⅱ', 'Ⅰ'); } put(b, page); blank(h.gap); page = false; } }
    if (g.area === null) continue;
    if (g.area){ const brk = page || p.newPage && ch === '실시' && areaNo > 0; const exact = {test: t => t === `<${g.area}>`}; let h = neat(h => h.k === 'area' && h.v === g.area && h.ch === ch, exact) || neat(h => h.k === 'area' && h.v === g.area, exact), b = h?.b; if (!h && (h = heads.find(h => h.k === 'area'))){ b = X.clone(h.b); const t = h.b.text, s = t.search(/[<〈《]/) + 1, e = t.search(/[>〉》]/); if (s > 0 && e > s) X.put(b, s, e - s, g.area); else b = null; } if (b){ if (!brk) blank(); put(b, brk); blank(h.gap); } }
    areaNo++; let n = 0; const many = g.parts.length > 1, dotted = g.parts.some(q => q.items.some(x => ITEM.test(x[0].text)));
    g.parts.forEach((q, k) => { if (k) blank(q.lead); q.items.forEach((x, m) => x.forEach((b, j) => { const c = put(b, k && !m && !j ? false : undefined), t = !j && many && ITEM.exec(c.text), w = !j && many && !t && dotted && MARKS.map(re => re.exec(c.text)).find(Boolean); if (t || w){ n++; const now = t ? t[0].trimStart() : w[1], at = (t || w)[0].indexOf(now); if (now !== n + '.' && X.put(c, at, now.length, n + '.')){ renum++; if (w) marks++; } } })); while (out.at(-1)?.blank) out.pop(); }); }
  if (!out.some(b => !b.blank)) throw Error('합칠 내용을 찾지 못했습니다.'); const first = parts[0].d.blocks[0]; if (out[0] !== first) out.unshift(X.holder(first)); // 용지·쪽 번호 설정은 첫 파일의 첫 문단에 있다
  out.forEach((b, i) => { if (b.d !== docs[0]) X.pagework(b); else if (i) X.section(b); }); const want = out.map(b => flat(b.full)), bytes = await X.build(docs, out), got = (await open(bytes)).blocks.map(b => flat(b.full));
  if (got.length !== want.length || got.some((t, i) => t !== want[i])) throw Error('합친 뒤 글이 달라져 만들지 않았습니다.'); return {...p, bytes, renum, marks, kind};
}
return {areasIn, open, parse, plan, build, nameOf, ITEM, kit: {hwp: HWP, hwpx: HWPX}};
})();
if (typeof module !== 'undefined') module.exports = Merge;
