// 서식 통일: 문단을 맨 앞 기호로 나누고 구분마다 정한 글꼴·크기·간격을 입힌다. 글자는 바꾸지 않는다.
// HWP는 HWP, HWPX는 HWPX 그대로 원본 파일의 모양 정보만 고친다.
const Form = (() => {
'use strict';
const {records, unrecords, bodyOf, units, readCfb, writeCfb, readZip, unzip, rezip, writeZip, pipe} = typeof Saver !== 'undefined' ? Saver.raw : require('./save.js').raw;
const has = v => v !== '' && v !== null && v !== undefined;
const HFT = /^(한양|신명 |중고딕$|신명조$|견고딕$|견명조$|명조$|고딕$|태고딕$|그래픽$|궁서$)/;
const PAGE = {top: '위', bottom: '아래', left: '왼쪽', right: '오른쪽', header: '머리말', footer: '꼬리말'}, MM = 7200 / 25.4;
const LONG = /^([1-9]|1[1246789]|15|2[0-3])$/, SKIP = /^(head|foot|fn  |en  |gso |tcmt)$/;

/* ── HWP ── */
const ALIGN = ['JUSTIFY', 'LEFT', 'RIGHT', 'CENTER', 'DISTRIBUTE', 'DISTRIBUTE_SPACE'], PARA = {left: 4, indent: 12, before: 16, after: 20}, SIDE = {left: 8, right: 12, top: 16, bottom: 20, header: 24, footer: 28};
const dv = d => new DataView(d.buffer, d.byteOffset, d.length);
function openHwp(u){
  const file = readCfb(u), info = file.list.find(x => x.path === 'DocInfo'), rs = records(bodyOf(file.list, info)), of = t => rs.filter(r => r.tag === t);
  const counts = of(17)[0].data.slice(), cv = dv(counts), faces = []; of(17)[0].data = counts;
  { const all = of(19); let k = 0; for (let l = 0; l < 7; l++){ const n = cv.getInt32(4 + l * 4, true); faces.push(all.slice(k, k + n)); k += n; } }
  const faceName = r => { const n = dv(r.data).getUint16(1, true); return new TextDecoder('utf-16le').decode(r.data.subarray(3, 3 + n * 2)); };
  const chars = of(21), paras = of(25), bullets = of(24), secs = [], list = [], pages = [], fontAt = new Map(), made = new Map();
  for (const f of file.list.filter(x => /^BodyText\/Section\d+$/.test(x.path || '')).sort((a, b) => a.path.match(/\d+/)[0] - b.path.match(/\d+/)[0])){
    const body = records(bodyOf(file.list, f)), ctrls = [], sec = secs.length; let top = -1; secs.push({f, body});
    for (let i = 0; i < body.length; i++){ const r = body[i];
      while (ctrls.length && ctrls.at(-1).level >= r.level) ctrls.pop();
      if (r.tag === 71) ctrls.push({level: r.level, id: String.fromCharCode(...r.data.subarray(0, 4)).split('').reverse().join(''), cells: false});
      else if (r.tag === 77 && ctrls.length){ ctrls.at(-1).cells = true; ctrls.at(-1).grid = dv(r.data).getUint16(4, true) > 1 && dv(r.data).getUint16(6, true) > 1; }
      else if (r.tag === 72 && ctrls.at(-1)?.id === 'tbl ' && ctrls.at(-1).cells && r.data.length >= 16){ const v = dv(r.data), t = ctrls.at(-1); t.cell = {t, c: v.getUint16(8, true), r: v.getUint16(10, true), cs: v.getUint16(12, true), rs: v.getUint16(14, true)}; } // 표 정보 뒤의 문단은 칸, 앞은 캡션
      else if (r.tag === 73){ r.data = r.data.slice(); pages.push(r); }
      else if (r.tag === 66){ if (!r.level) top++; const own = []; for (let k = i + 1; k < body.length && body[k].tag >= 67 && body[k].tag <= 70; k++) own.push(body[k]);
        r.data = r.data.slice(); const v = dv(r.data), t = own.find(x => x.tag === 67), c = own.find(x => x.tag === 68), id = v.getUint16(8, true), runs = [];
        const store = () => { c.data = new Uint8Array(runs.length * 8); const o = dv(c.data); runs.forEach((x, k) => { o.setUint32(k * 8, x.at, true); o.setUint32(k * 8 + 4, x.id, true); }); v.setUint16(12, runs.length, true); }, run = (at, id) => ({at, text: '', pos: [], id, set(n){ if (n !== this.id){ this.id = n; store(); } }});
        if (c){ const cd = dv(c.data); for (let p = 0; p + 8 <= c.data.length; p += 8) runs.push(run(cd.getUint32(p, true), cd.getUint32(p + 4, true))); }
        if (t && runs.length){ const w = units(t.data); let q = 0; for (let x = 0; x < w.length;){ const ch = w[x], big = ch < 32 && LONG.test(ch); while (runs[q + 1] && runs[q + 1].at <= x) q++; const z = ch >= 32 ? String.fromCharCode(ch) : ch === 9 || ch === 10 || ch === 30 || ch === 31 ? '\u00a0' : ''; if (z){ runs[q].text += z; runs[q].pos.push(x); } x += big ? 8 : 1; } }
        const pd = paras[id] && dv(paras[id].data), b = pd && (pd.getUint32(0, true) >>> 23 & 3) === 3 && bullets[pd.getUint16(30, true) - 1];
        list.push({sec, top, deep: r.level > 0, runs, bare: !t || units(t.data).every(c => c >= 32 || c === 13) && !runs.some(x => x.text.trim()), text: runs.map(x => x.text).join(''), para: id, set(n){ this.para = n; v.setUint16(8, n, true); }, bullet: b && b.data.length >= 14 ? String.fromCharCode(dv(b.data).getUint16(12, true)) : '',
          grid: !!ctrls.findLast(x => x.id === 'tbl ')?.grid, cell: ctrls.at(-1)?.id === 'tbl ' ? ctrls.at(-1).cell : null, cut(i){ for (const [k, x] of runs.entries()){ if (i < x.text.length){ if (i > 0){ const n = run(x.pos[i], x.id); n.text = x.text.slice(i); n.pos = x.pos.splice(i); x.text = x.text.slice(0, i); runs.splice(k + 1, 0, n); store(); } return true; } i -= x.text.length; } return true; },
          where: ctrls.some(x => SKIP.test(x.id)) ? 'skip' : ctrls.some(x => x.id === 'tbl ' && x.cells) ? 'table' : 'body'}); }
    }
  }
  const fonts = face => { if (!fontAt.has(face)) fontAt.set(face, faces.map((g, l) => { let i = g.findIndex(r => faceName(r) === face); if (i >= 0) return i;
    const d = new Uint8Array(3 + face.length * 2), v = dv(d); d[0] = HFT.test(face) ? 2 : 1; v.setUint16(1, face.length, true); [...face].forEach((c, k) => v.setUint16(3 + k * 2, c.charCodeAt(0), true));
    const r = {tag: 19, level: g[0]?.level ?? 1, data: d}, after = g.at(-1) || faces.slice(0, l).flat().at(-1) || rs.filter(x => x.tag < 19).at(-1); rs.splice(rs.indexOf(after) + 1, 0, r); g.push(r); cv.setInt32(4 + l * 4, g.length, true); return g.length - 1; })); return fontAt.get(face); };
  const derive = (kind, group, slot, id, r, fix) => { const k = kind + id + '|' + r.id; if (made.has(k)) return made.get(k); if (!group[id]) return id; const d = group[id].data.slice(); fix(d, dv(d)); let out = id;
    if (d.some((x, i) => x !== group[id].data[i])){ const n = {...group[id], data: d}; rs.splice(rs.indexOf(group.at(-1)) + 1, 0, n); group.push(n); cv.setInt32(slot * 4, group.length, true); out = group.length - 1; } made.set(k, out); return out; };
  return {list,
    size: id => chars[id] ? dv(chars[id].data).getInt32(42, true) : 0,
    char(id){ const c = chars[id]; if (!c) return {}; const v = dv(c.data), f = faces[0][v.getUint16(0, true)]; return {font: f ? faceName(f) : '', size: v.getInt32(42, true) / 100, bold: v.getUint32(46, true) & 2 ? 'on' : 'off', ratio: c.data[14], spacing: v.getInt8(21)}; },
    para(id){ const p = paras[id]; if (!p) return {}; const v = dv(p.data), a = v.getUint32(0, true), o = {align: ALIGN[a >>> 2 & 7] || ''}; for (const k in PARA) o[k] = v.getInt32(PARA[k], true) / 200;
      const late = p.data.length >= 54; if ((late ? v.getUint32(46, true) & 31 : a & 3) === 0) o.line = v.getInt32(late ? 50 : 24, true); return o; },
    makeChar: (id, r) => derive('c', chars, 9, id, r, (d, v) => { if (has(r.font)) fonts(r.font).forEach((x, i) => v.setUint16(i * 2, x, true)); if (has(r.size)) v.setInt32(42, Math.round(r.size * 100), true);
      for (let i = 0; i < 7; i++){ if (has(r.ratio)) d[14 + i] = r.ratio; if (has(r.spacing)) v.setInt8(21 + i, r.spacing); } if (r.bold) v.setUint32(46, (r.bold === 'on' ? v.getUint32(46, true) | 2 : v.getUint32(46, true) & ~2) >>> 0, true); }),
    makePara: (id, r) => derive('p', paras, 13, id, r, (d, v) => { if (has(r.align)) v.setUint32(0, (v.getUint32(0, true) & ~28 | ALIGN.indexOf(r.align) << 2) >>> 0, true); for (const k in PARA) if (has(r[k])) v.setInt32(PARA[k], Math.round(r[k] * 200), true);
      if (has(r.line)){ v.setUint32(0, (v.getUint32(0, true) & ~3) >>> 0, true); v.setInt32(24, r.line, true); if (d.length >= 54){ v.setUint32(46, (v.getUint32(46, true) & ~31) >>> 0, true); v.setInt32(50, r.line, true); } } }),
    margin: k => pages[0] && dv(pages[0].data).getUint32(SIDE[k], true), setMargin(k, x){ for (const p of pages) dv(p.data).setUint32(SIDE[k], x, true); },
    async bytes(){ // 줄 위치는 지워 한글이 열 때 다시 잡게 한다
      const packed = file.list.find(x => x.path === 'FileHeader').data[36] & 1, pack = async b => packed ? pipe(b, new CompressionStream('deflate-raw')) : b;
      for (const {f, body} of secs){ for (const r of body) if (r.tag === 66) dv(r.data).setUint16(16, 0, true); f.data = await pack(unrecords(body.filter(r => r.tag !== 69))); }
      info.data = await pack(unrecords(rs)); return writeCfb(file); }};
}

/* ── HWPX ── */
const NS = {hh: 'http://www.hancom.co.kr/hwpml/2011/head', hc: 'http://www.hancom.co.kr/hwpml/2011/core'}, LANGS = ['hangul', 'latin', 'hanja', 'japanese', 'other', 'symbol', 'user'], MARGIN = {left: 'left', indent: 'intent', before: 'prev', after: 'next'};
const kids = (e, n) => [...e.children].filter(c => c.localName === n), kid = (e, n) => kids(e, n)[0], all = (e, n) => [...e.getElementsByTagNameNS('*', n)];
const half = e => { for (let a = e.parentElement; a; a = a.parentElement) if (a.localName === 'case') return 100; return 200; }; // 여백을 두 벌(1pt=100, 1pt=200)로 저장한다
const inner = t => [...t.childNodes].map(n => n.nodeType === 3 || n.nodeType === 4 ? n.data : n.nodeType !== 1 ? '' : /^(tab|nbSpace|fwSpace|lineBreak)$/.test(n.localName) ? '\u00a0' : inner(n)).join('');
async function openHwpx(u){
  const zip = readZip(u), parse = async f => { const s = new TextDecoder().decode(await unzip(f)), dom = new DOMParser().parseFromString(s, 'application/xml'); if (dom.getElementsByTagName('parsererror').length) throw Error('암호가 걸려 있거나 손상된 문서입니다.'); return {f, dom, decl: (s.match(/^\uFEFF?<\?xml[^>]*\?>/) || [''])[0]}; };
  const hf = zip.find(f => f.name === 'Contents/header.xml'), sf = zip.filter(f => /^Contents\/section\d+\.xml$/.test(f.name)).sort((a, b) => a.name.match(/\d+/)[0] - b.name.match(/\d+/)[0]); if (!hf || !sf.length) throw Error('HWPX 문서 구조를 찾을 수 없습니다.');
  const head = await parse(hf), secs = []; for (const f of sf) secs.push(await parse(f));
  const byId = n => new Map(all(head.dom, n).map(e => [e.getAttribute('id'), e])), chars = byId('charPr'), paras = byId('paraPr'), bullets = byId('bullet'), fontAt = new Map(), made = new Map();
  const hangul = new Map(all(head.dom, 'fontface').filter(x => x.getAttribute('lang') === 'HANGUL').flatMap(x => kids(x, 'font').map(f => [f.getAttribute('id'), f])));
  const cellOf = new Map(), list = secs.flatMap((s, sec) => { let top = -1; return all(s.dom, 'p').filter(p => /paragraph$/.test(p.namespaceURI)).map(p => { const deep = p.parentElement !== s.dom.documentElement; if (!deep) top++;
    const run = e => ({e, text: kids(e, 't').map(inner).join(''), id: e.getAttribute('charPrIDRef'), set(n){ this.id = n; e.setAttribute('charPrIDRef', n); }}), runs = kids(p, 'run').map(run); let where = 'body', grid = null, cell = null;
    for (let a = p.parentElement; a; a = a.parentElement){ if (/^(header|footer|footNote|endNote|drawText|hiddenComment)$/.test(a.localName)){ where = 'skip'; break; } if (a.localName === 'tc'){ where = 'table'; if (!cell){ const q = kid(a, 'cellAddr'), z = kid(a, 'cellSpan'); cell = cellOf.get(a) || {t: a.parentElement.parentElement, c: +q?.getAttribute('colAddr'), r: +q?.getAttribute('rowAddr'), cs: +(z?.getAttribute('colSpan') || 1), rs: +(z?.getAttribute('rowSpan') || 1)}; cellOf.set(a, cell); } } if (a.localName === 'tbl') grid ??= +a.getAttribute('rowCnt') > 1 && +a.getAttribute('colCnt') > 1; }
    const cut = i => { for (const [k, x] of runs.entries()){ if (i >= x.text.length){ i -= x.text.length; continue; } if (!i) return true; // 글자 i 앞에서 조각을 둘로 나눈다
      for (const t of kids(x.e, 't')) for (const n of [...t.childNodes]){ const len = n.nodeType === 3 || n.nodeType === 4 ? n.data.length : n.nodeType !== 1 ? 0 : /^(tab|nbSpace|fwSpace|lineBreak)$/.test(n.localName) ? 1 : inner(n).length; if (i >= len){ i -= len; continue; } if (i && n.nodeType === 1) return false;
        const r2 = x.e.cloneNode(false), t2 = t.cloneNode(false); let m = i ? n.splitText(i) : n; while (t.nextSibling) r2.append(t.nextSibling); while (m){ const next = m.nextSibling; t2.append(m); m = next; } r2.prepend(t2); x.e.after(r2); runs.splice(k, 1, run(x.e), run(r2)); return true; } return false; } return true; };
    const id = p.getAttribute('paraPrIDRef'), h = paras.get(id) && kid(paras.get(id), 'heading'), b = h?.getAttribute('type') === 'BULLET' && bullets.get(h.getAttribute('idRef'));
    return {sec, top, deep, runs, where, grid: !!grid, cell, cut, el: p, bare: !runs.some(r => r.text.trim()) && kids(p, 'run').every(r => [...r.children].every(c => c.localName === 't')), text: runs.map(r => r.text).join(''), para: id, set(n){ this.para = n; p.setAttribute('paraPrIDRef', n); }, bullet: b ? b.getAttribute('char') || '' : ''}; }); });
  const fonts = face => { if (!fontAt.has(face)){ const ids = {}; for (const g of all(head.dom, 'fontface')){ const fs = kids(g, 'font'); let f = fs.find(x => x.getAttribute('face') === face);
    if (!f){ f = head.dom.createElementNS(NS.hh, 'hh:font'); for (const [k, v] of [['id', Math.max(-1, ...fs.map(x => +x.getAttribute('id'))) + 1], ['face', face], ['type', HFT.test(face) ? 'HFT' : 'TTF'], ['isEmbedded', 0]]) f.setAttribute(k, v); g.append(f); g.setAttribute('fontCnt', fs.length + 1); }
    ids[g.getAttribute('lang').toLowerCase()] = f.getAttribute('id'); } fontAt.set(face, ids); } return fontAt.get(face); };
  const derive = (kind, map, id, r, fix) => { const k = kind + id + '|' + r.id; if (made.has(k)) return made.get(k); const src = map.get(id); if (!src) return id; const c = src.cloneNode(true); fix(c); let out = id;
    if (!c.isEqualNode(src)){ out = String(Math.max(...[...map.keys()].map(Number)) + 1); c.setAttribute('id', out); src.parentElement.append(c); src.parentElement.setAttribute('itemCnt', src.parentElement.children.length); map.set(out, c); } made.set(k, out); return out; };
  const margins = secs.flatMap(s => all(s.dom, 'pagePr')).map(p => kid(p, 'margin')).filter(Boolean);
  return {list, x: {zip, head, secs},
    size: id => +chars.get(id)?.getAttribute('height') || 0,
    char(id){ const c = chars.get(id); if (!c) return {}; const v = n => kid(c, n)?.getAttribute('hangul'), f = hangul.get(v('fontRef')); return {font: f ? f.getAttribute('face') : '', size: c.getAttribute('height') / 100, bold: kid(c, 'bold') ? 'on' : 'off', ratio: +(v('ratio') ?? 100), spacing: +(v('spacing') ?? 0)}; },
    para(id){ const p = paras.get(id); if (!p) return {}; const o = {align: kid(p, 'align')?.getAttribute('horizontal') || ''}, m = all(p, 'margin')[0], l = all(p, 'lineSpacing')[0];
      if (m) for (const k in MARGIN){ const e = kid(m, MARGIN[k]); if (e) o[k] = e.getAttribute('value') / half(m); } if (l?.getAttribute('type') === 'PERCENT') o.line = +l.getAttribute('value'); return o; },
    makeChar: (id, r) => derive('c', chars, id, r, c => { const every = (n, v) => { const e = kid(c, n); if (e) for (const l of LANGS) e.setAttribute(l, typeof v === 'object' ? v[l] ?? e.getAttribute(l) : v); };
      if (has(r.font)) every('fontRef', fonts(r.font)); if (has(r.size)) c.setAttribute('height', Math.round(r.size * 100)); if (has(r.ratio)) every('ratio', r.ratio); if (has(r.spacing)) every('spacing', r.spacing);
      const b = kid(c, 'bold'); if (r.bold === 'off' && b) b.remove(); if (r.bold === 'on' && !b) c.insertBefore(head.dom.createElementNS(NS.hh, 'hh:bold'), [...c.children].find(x => /^(underline|strikeout|outline|shadow|emboss|engrave|supscript|subscript)$/.test(x.localName)) || null); }),
    makePara: (id, r) => derive('p', paras, id, r, p => { if (has(r.align)) kid(p, 'align')?.setAttribute('horizontal', r.align);
      for (const m of all(p, 'margin')) for (const k in MARGIN) if (has(r[k])){ let e = kid(m, MARGIN[k]); if (!e){ e = head.dom.createElementNS(NS.hc, 'hc:' + MARGIN[k]); m.append(e); } e.setAttribute('value', Math.round(r[k] * half(m))); e.setAttribute('unit', 'HWPUNIT'); }
      if (has(r.line)) for (const l of all(p, 'lineSpacing')){ l.setAttribute('type', 'PERCENT'); l.setAttribute('value', r.line); } }),
    margin: k => margins[0] && +margins[0].getAttribute(k), setMargin(k, x){ for (const m of margins) m.setAttribute(k, x); },
    async bytes(){ for (const s of secs) for (const l of all(s.dom, 'linesegarray')) l.remove(); for (const {f, dom, decl} of [head, ...secs]) await rezip(f, new TextEncoder().encode(decl + new XMLSerializer().serializeToString(dom.documentElement))); return writeZip(zip); }};
}
const open = async u => u[0] === 0xD0 ? openHwp(u) : openHwpx(u);

/* ── 문단 구분 ── */
const NUM = [[/^\d+\.$/, /^\d{1,2}\.(?!\d|\s+\d{1,2}\.(?:\s|\(|$))/], [/^\d+\)$/, /^\d+\)/], [/^\(\d+\)$/, /^\(\d+\)/], [/^[가-하]\.$/, /^[가나다라마바사아자차카타파하]\./], [/^[가-하]\)$/, /^[가나다라마바사아자차카타파하]\)/],
  [/^\([가-하]\)$/, /^\([가나다라마바사아자차카타파하]\)/], [/^[①-⑳]$/, /^[①-⑳]/], [/^[㉮-㉻]$/, /^[㉮-㉻]/], [/^[Ⅰ-Ⅻ]\.?$/, /^[Ⅰ-Ⅻ]/]];
function hasMark(text, mark){
  if (mark === '(단위)') return /^\([^()]*단위\s*[:：][^()]*\)?$/.test(text);
  const n = NUM.find(([m]) => m.test(mark)); if (n) return n[1].test(text);
  if (!text.startsWith(mark)) return false; const next = text.slice(mark.length, mark.length + 1);
  if (/^[\p{L}\p{N}]$/u.test(mark)) return !next || next === ' '; // ㅇ, o 등 글자는 뒤에 빈칸이 있어야 기호
  if (next === mark) return false; // ○○팀 같은 자리표시
  return !(mark === '-' && /[\d.\-]/.test(next)); // -5%, --- 제외
}
function classify(d, form, over = {}, blank){ // blank: 기호만 있고 글이 없는 문단도 나눈다(빈 양식)
  let title = form.title, front = true; const marks = form.rules.filter(r => !r.fixed).flatMap(r => r.marks.split(/\s+/).filter(Boolean).map(m => [m, r.id]));
  return d.list.map((p, i) => { const text = (p.bullet ? p.bullet + ' ' : '') + p.text.replace(/[\s\u3000]+/g, ' ').trim(); let id = 'keep';
    if ((p.text.trim() || blank && p.bullet) && p.where !== 'skip'){ const hit = marks.find(([m]) => hasMark(text, m)); if (hit && p.where === 'body') front = false;
      if (title && !hit && text.length <= 60) id = 'title'; else if (p.where === 'table') id = form.table && hit ? hit[1] : 'table'; else id = hit ? hit[1] : front && /CENTER|RIGHT/.test(d.para(p.para).align) ? 'keep' : 'body'; title = false; } // 첫 항목 앞의 가운데·오른쪽 글은 표지의 날짜·부서명
    return over[i] || id; });
}
function smallRuns(d, p, bold, form, size){ // size: 맞출 크기. 그보다 작지 않으면 작은 글씨가 아니다
  // 괄호 속(제목류는 쌍점 뒤도) 작은 글씨는 일부러 줄인 것으로 보고 그대로 둔다
  const out = new Set(); if (!form.small) return out; const max = Math.max(0, ...p.runs.filter(x => x.text.trim()).map(x => d.size(x.id))); let depth = 0, tail = false;
  for (const x of p.runs){ let inside = 0, total = 0; for (const c of x.text){ if (/[(（]/.test(c)) depth++; if (c.trim()){ total++; if (depth > 0 || tail) inside++; } if (/[)）]/.test(c)) depth = Math.max(0, depth - 1); if (/[:：]/.test(c) && bold) tail = true; }
    if (total && d.size(x.id) < max && !(size && d.size(x.id) >= size * 100) && inside * 2 >= total) out.add(x); }
  return out;
}
const LABEL = /^[\s\u3000]*[○◯◦ㅇo]?[\s\u3000]*([(（][^()（）]{1,30}[)）])/;
function labelOf(p, r){ // ○ 바로 뒤의 (소제목) 자리 → [시작, 끝]
  const m = r.label && p.where === 'body' && LABEL.exec(p.text); return m && /[가-힣]/.test(m[1]) && !/단위\s*[:：]|현재\s*[)）]/.test(m[1]) ? [m[0].length - m[1].length, m[0].length] : null;
}
function fit(d, p, r){ // 표로 만든 제목 상자(한 줄·한 칸)와 표 안의 아주 큰 제목은 글꼴만 맞춘다
  if (r.id !== 'table' || p.grid && !(has(r.size) && p.runs.some(x => x.text.trim() && d.size(x.id) > r.size * 160))) return r; return {...r, id: 'table상자', size: '', ratio: '', spacing: '', line: ''};
}
function thickCells(d){ // 숫자 표의 칸 → 굵게(true)·보통(false)
  const tables = new Map(), out = new Map(); for (const p of d.list){ const x = p.cell; if (p.where !== 'table' || !p.grid || !x) continue; if (!tables.has(x.t)) tables.set(x.t, new Map()); const m = tables.get(x.t); m.set(x, (m.get(x) || '') + p.text); }
  for (const m of tables.values()){ const cells = [...m].map(([x, text]) => ({x, r: x.r, c: x.c, rs: x.rs, cs: x.cs, text})), on = cells.length && Calc.thick(cells); if (on) for (const c of cells) out.set(c.x, on.has(c)); } return out;
}
async function apply(u, form, over, only){ // only: 문단 번호 → 맞출 항목들. 없으면 전부 // → {bytes, n: 서식을 맞춘 문단 수}
  const d = await open(u), before = JSON.stringify(d.list.map(p => p.text)), thick = thickCells(d), cls = classify(d, form, over), rules = new Map(form.rules.map(r => [r.id, r])); let n = 0;
  const top = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0], tiny = new Map(); // 구분마다 괄호 속 작은 글씨에 가장 많이 쓴 크기
  if (!only) d.list.forEach((p, i) => { const r = rules.get(cls[i]); if (!r || r.id === 'table') return; for (const x of smallRuns(d, p, r.bold === 'on', form, r.size)){ const m = tiny.get(r.id) || tiny.set(r.id, new Map()).get(r.id), z = d.size(x.id) / 100; m.set(z, (m.get(z) || 0) + 1); } });
  if (!only && form.even){ const flat = d.list.map((p, i) => ({p, c: cls[i]})).filter(({p}) => !p.deep), gaps = new Map(), look = p => `${d.size(p.runs[0].id) / 100}|${d.para(p.para).line ?? ''}`; // 항목 사이에 한 줄 띄운 곳의 높이
    flat.forEach(({p}, k) => { const q = flat[k + 1]; if (!p.bare || !p.runs.length || !k || !q || q.p.bare || flat[k - 1].p.bare || flat[k - 1].p.sec !== p.sec || !/^[rm]\d/.test(q.c)) return; gaps.has(q.c) ? gaps.get(q.c).push(p) : gaps.set(q.c, [p]); });
    for (const [c, ps] of gaps){ const m = new Map(); for (const p of ps) m.set(look(p), (m.get(look(p)) || 0) + 1); const best = top(m), [size, line] = best.split('|').map(x => x === '' ? '' : +x), r = {...rule('gap' + c, '', '', '', size, '', line), ratio: '', spacing: ''}; for (const p of ps) if (look(p) !== best){ p.set(d.makePara(p.para, r)); for (const x of p.runs) x.set(d.makeChar(x.id, r)); } } }
  d.list.forEach((p, i) => { let r = rules.get(cls[i]); if (!r && !only && p.bare && p.where === 'table' && p.grid) r = rules.get('table'); // 빈 칸도 나중에 적을 글을 위해 맞춘다
    if (!r || only && !only.has(i)) return; n++; const table = r.id === 'table', at = r.label === 'on' && (!only || only.get(i).has('label')) && labelOf(p, r), name = at && p.cut(at[1]) && p.cut(at[0]) ? new Set() : null; if (name){ let o = 0; for (const x of p.runs){ if (o >= at[0] && o < at[1]) name.add(x); o += x.text.length; } } r = fit(d, p, r); const small = table ? new Set() : smallRuns(d, p, r.bold === 'on', form, r.size); if (only){ const ks = [...only.get(i)].sort(), q = {...r, id: r.id + ks}; for (const [k] of COLS) if (!ks.includes(k)) q[k] = ''; r = q; } if (table && rules.get('table').cells === 'on' && thick.has(p.cell) && !/상자/.test(r.id) && (!only || only.get(i).has('cellOn') || only.get(i).has('cellOff'))){ const bold = thick.get(p.cell) ? 'on' : 'off'; r = {...r, id: r.id + '칸' + bold, bold}; } p.set(d.makePara(p.para, r)); const name2 = {...r, id: r.id + '소제목', bold: 'on'}; for (const x of p.runs) if (!small.has(x)) x.set(d.makeChar(x.id, name?.has(x) ? name2 : r)); else if (!only) x.set(d.makeChar(x.id, {...r, id: r.id + '작게' + !!name?.has(x), size: top(tiny.get(r.id) || []) ?? '', ...(name?.has(x) && {bold: 'on'})})); });
  for (const k in PAGE) if (has(form.page[k])) d.setMargin(k, Math.round(form.page[k] * MM));
  const bytes = await d.bytes(); if (JSON.stringify((await open(bytes)).list.map(p => p.text)) !== before) throw Error('글자 내용이 달라져 적용하지 않았습니다.'); return {bytes, n};
}
function extract(d, form, blank){ // 기준 문서에서 구분별로 가장 많이 쓰인 값을 양식으로
  const cls = classify(d, form, {}, blank), out = structuredClone(form), found = [], top = m => [...m].sort((a, b) => b[1] - a[1])[0];
  const typed = p => blank && !p.text.replace(HEAD, '').trim() ? p.runs.slice(-1) : null; // 기호 뒤가 비었으면 거기에 글을 칠 때의 모양(끝 글자 모양)
  for (const r of out.rules){ const tally = {}, count = (o, w) => { for (const k in o) if (has(o[k])){ const m = tally[k] ??= new Map(); m.set(o[k], (m.get(o[k]) || 0) + w); } };
    d.list.forEach((p, i) => { if (cls[i] !== r.id) return; if (r.id === 'table' && !p.grid){ for (const x of p.runs) if (x.text.trim()) count({font: d.char(x.id).font}, x.text.trim().length); return; } count(d.para(p.para), 1); const end = typed(p), small = smallRuns(d, p, true, form); if (end) for (const x of end) count(d.char(x.id), 1); else for (const x of p.runs) if (x.text.trim() && !small.has(x)) count(d.char(x.id), x.text.trim().length); });
    if (!Object.keys(tally).length) continue; found.push(r.name); if (r.id === 'table'){ for (const k of TABLE) if (tally[k]) r[k] = top(tally[k])[0]; if (tally.spacing && top(tally.spacing)[1] < [...tally.spacing.values()].reduce((a, b) => a + b) * .6) r.spacing = 0; continue; } // 굵기·정렬은 머리글과 숫자 칸이 달라 그대로 둔다. 자간은 칸에 맞추려 저마다 좁힌 것이면 0
    for (const k in tally) r[k] = top(tally[k])[0]; if (tally.bold?.size > 1){ const [v, w] = top(tally.bold); r.bold = blank ? v : v === 'on' && w / [...tally.bold.values()].reduce((a, b) => a + b) >= .9 ? 'on' : ''; } }
  for (const k in PAGE) if (has(d.margin(k))) out.page[k] = Math.round(d.margin(k) / MM * 10) / 10;
  return {form: out, found};
}

const TABLE = ['font', 'size', 'ratio', 'spacing', 'line'];
/* ── 서로 다른 곳 찾기: 같은 구분끼리 비교한다 ── */
const CHAR = ['font', 'size', 'bold', 'ratio', 'spacing'], ONE = /^[○◯◦ㅇo\-–―·※*□■❏❑▶]$/;
const HEAD = /^([\s\u3000]*)([○◯◦ㅇo\-–―·※*□■❏❑▶]|\d+[.)]|\(\d+\)|[가-하][.)]|\([가-하]\)|[①-⑳㉮-㉻]|[Ⅰ-Ⅻ]\.?)([\s\u3000]*)/;
function headOf(p, t, blank){ // 문단 앞머리 → {k: 앞 빈칸·기호·뒤 빈칸, m, one}. 견줄 수 없으면 null
  if (p.where !== 'body' || p.bullet || t === null || /^[\s\u3000]*\S{0,4}[ \u3000]*\u00a0/.test(p.text)) return null; // 탭·고정폭 빈칸으로 띄운 줄은 글자로 고칠 수 없다
  const m = HEAD.exec(t); if (!m || !m[0].trim() || m[0].length === t.length && !blank) return null; const one = ONE.test(m[2]), gap = m[0].length === t.length ? ' ' : m[3]; return {k: m[1] + '\n' + (one ? m[2] : '') + '\n' + gap, m, one};
}
const most = (h, one) => [...h].filter(x => !!x[0].split('\n')[1] === one).sort((a, b) => b[1] - a[1])[0]?.[0];
const MORE = [['□ 항목', '□ ■ ❏ ❑'], ['▶ 항목', '▶ ▷ ►'], ['◇ 항목', '◇ ◆'], ['가. 항목', '가.'], ['1) 항목', '1)'], ['가) 항목', '가)'], ['(1) 항목', '(1)'], ['(가) 항목', '(가)'], ['① 항목', '①'], ['☞ 참고', '☞']];
function learn(d, base){ // 참조할 문서 → 양식. 그 문서에 있는 구분은 그 모양대로, 없는 구분은 원래대로 둔다
  const from = structuredClone(base), used = new Set(from.rules.flatMap(r => (r.marks || '').split(/\s+/))), body = d.list.filter(p => p.where === 'body' && p.text.trim()).map(p => (p.bullet ? p.bullet + ' ' : '') + p.text.replace(/[\s\u3000]+/g, ' ').trim());
  MORE.forEach(([name, marks], i) => { const ms = marks.split(' '); if (!ms.some(m => used.has(m)) && body.some(t => ms.some(m => hasMark(t, m)))) from.rules.splice(-3, 0, rule('m' + i, name, marks, '', '', '', '', {ratio: '', spacing: ''})); });
  from.small = true; for (const r of from.rules) for (const [k] of COLS) r[k] = ''; const first = d.list.find(p => p.where !== 'skip' && p.text.trim()), tops = p => Math.max(0, ...p.runs.filter(x => x.text.trim()).map(x => d.size(x.id)));
  if (first && first.text.trim().length <= 60){ const t = (first.bullet || '') + first.text.trim(), marked = from.rules.some(r => !r.fixed && r.marks.split(/\s+/).some(m => m && hasMark(t.replace(/[\s\u3000]+/g, ' '), m))), rest = d.list.filter(p => p !== first && p.where === 'body' && p.text.trim()).map(tops).sort((a, b) => a - b);
    from.title = !marked && (!rest.length || d.para(first.para).align === 'CENTER' || tops(first) > rest[rest.length >> 1] * 1.15); } // 맨 위의 크거나 가운데에 둔 줄은 제목
  const {form, found} = extract(d, from, true), cls = classify(d, form, {}, true), heads = {}, by = id => form.rules.find(r => r.id === id);
  const plain = (where, from) => { const n = new Map(); d.list.forEach((p, i) => { if (i < from || p.where !== where || p.text.trim() || p.bullet || !p.runs.length) return; const k = p.runs.at(-1).id + '|' + p.para, v = n.get(k) || n.set(k, {n: 0, p}).get(k); v.n++; }); const v = [...n.values()].sort((a, b) => b.n - a.n)[0]; return v && {...d.char(v.p.runs.at(-1).id), ...d.para(v.p.para)}; }; // 글 없는 줄의 모양
  const start = cls.findIndex((c, i) => d.list[i].where === 'body' && /^[rm]\d/.test(c));
  if (start >= 0 && !['r4', 'r5', 'r6', 'body'].some(id => found.includes(by(id)?.name))){ const v = plain('body', start); if (v) for (const id of ['r4', 'r5', 'r6', 'r7', 'body']) if (by(id) && !found.includes(by(id).name)){ for (const k of ['font', 'size', 'ratio', 'spacing', 'line']) if (has(v[k])) by(id)[k] = v[k]; found.push(by(id).name); } } // 제목 아래를 비워 둔 양식: 비워 둔 줄의 모양으로 쓴다
  let noTable = false; { const t = by('table'), v = has(t.font) ? null : plain('table', 0), b = base.rules.find(r => r.id === 'table'); if (v?.font) for (const k of ['font', 'size', 'line']) if (has(v[k])) t[k] = v[k]; noTable = !has(t.font); for (const k of TABLE) if (!has(t[k])) t[k] = b[k]; if (!found.includes(t.name) && (found.length || !noTable)) found.push(t.name); } // 양식에 표가 없으면 기본값으로라도 통일한다
  for (const r of form.rules) if (r.marks?.includes('○')){ let on = 0, all = 0; r.label = 'on'; d.list.forEach((p, i) => { const at = cls[i] === r.id && labelOf(p, r); if (!at) return; let o = 0; all++; on += p.runs.some(x => { const hit = o < at[1] && o + x.text.length > at[0] && /[가-힣]/.test(x.text) && d.char(x.id).bold === 'on'; o += x.text.length; return hit; }); }); if (on * 2 < all) r.label = 'off'; }
  for (const r of form.rules){ const h = new Map(), n = new Map(); d.list.forEach((p, i) => { if (cls[i] !== r.id) return; const v = d.para(p.para).indent; n.set(v, (n.get(v) || 0) + 1); const x = !r.fixed && headOf(p, p.text, true); if (x) h.set(x.k, (h.get(x.k) || 0) + 1); });
    const all = [...n.values()].reduce((a, b) => a + b, 0); if (Math.max(0, ...n.values()) < all * .9) r.indent = ''; // 첫 줄은 글 길이에 맞춰 저마다 준 값이면 따르지 않는다
    if (h.size) heads[r.id] = [most(h, true), most(h, false)].filter(Boolean); }
  // 한두 줄뿐이거나 글이 없는 항목은 그 줄에만 있던 값일 수 있다: 자간은 다른 항목과 같은 값만, 첫 줄 0과 기호 너비를 넘는 내어쓰기는 따르라는 뜻으로 보지 않는다
  const weak = form.rules.filter(r => { const ps = d.list.filter((p, i) => cls[i] === r.id); return ps.length && (ps.length <= 2 || ps.every(p => !p.text.replace(HEAD, '').trim())); }), notes = [], sp = new Map(); for (const r of form.rules) if (has(r.spacing)) sp.set(r.spacing, (sp.get(r.spacing) || 0) + 1);
  const usual = [...sp].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0]?.[0];
  for (const r of weak){ if (has(r.spacing) && r.spacing !== usual){ notes.push(`${r.name} 자간 ${r.spacing}% → ${usual}%`); r.spacing = usual; } const lead = Math.max(4, ...(heads[r.id] || []).map(h => h.replace(/\n/g, '').length + 1)); if (r.indent === 0 || Math.abs(r.indent) > lead * (r.size || 15)) r.indent = ''; }
  // 내어쓰기: 정한 값이 없으면 둘째 줄이 글 첫머리에 맞도록 앞 빈칸·기호 너비만큼(한글 1자, 빈칸·숫자 반 자), 기호 없는 구분은 0
  for (const r of form.rules) if (!r.fixed && found.includes(r.name) && !r.indent){ const h = !/^r[0-3]$/.test(r.id) && heads[r.id]?.[0], [a, b, c] = h ? h.split('\n') : []; r.indent = h ? -Math.round([...a + (b || r.marks.split(/\s+/)[0]) + c].reduce((n, x) => n + (/[\x20-\x7e]/.test(x) ? .5 : 1), 0) * (r.size || 14) * 2) / 2 : 0; }
  form.small = false; form.even = true;
  form.heads = heads; return {form, found, notes, noTable};
}
function odd(d, form, over, textOf){ // → {found: [{i, id, key, now, to}], tally: 구분|항목 → 값마다 문단 수}
  const cls = classify(d, form, over), rules = new Map(form.rules.map(r => [r.id, r])), found = [], heads = new Map(), mine = [], tally = new Map(), thick = thickCells(d);
  d.list.forEach((p, i) => { const r = rules.get(cls[i]); if (!r) return; const seen = new Set(), put = (key, now, want = r[key]) => { const k = key + '|' + now; if (has(now) && !seen.has('=' + k)){ seen.add('=' + k); const t = tally.get(r.id + '|' + key) || tally.set(r.id + '|' + key, new Map()).get(r.id + '|' + key); t.set(now, (t.get(now) || 0) + 1); } if (has(want) && has(now) && now !== want && !seen.has(k)){ seen.add(k); found.push({i, id: r.id, key, now, to: want}); } }, v = fit(d, p, r), small = r.id === 'table' ? new Set() : smallRuns(d, p, r.bold === 'on', form, r.size), at = r.label === 'on' && labelOf(p, r); let o = 0;
    for (const x of p.runs){ const a = o, name = at && a < at[1] && (o += x.text.length) > at[0]; if (!name) o = a + x.text.length; if (!x.text.trim() || small.has(x)) continue; const c = d.char(x.id), part = name ? x.text.slice(Math.max(0, at[0] - a), at[1] - a) : ''; if (/[\p{L}\p{N}]/u.test(part)) put('label', c.bold, 'on');
      for (const k of CHAR) if ((/[\p{L}\p{N}]/u.test(x.text) || k === 'size') && !(k === 'bold' && name && !/[\p{L}\p{N}]/u.test(x.text.slice(at[1] - a)))) put(k, c[k], v[k]); }
    if (r.id === 'table' && r.cells === 'on' && v === r && thick.has(p.cell)){ const want = thick.get(p.cell) ? 'on' : 'off', x = p.runs.find(x => /[\p{L}\p{N}]/u.test(x.text) && d.char(x.id).bold !== want); if (x) found.push({i, id: r.id, key: want === 'on' ? 'cellOn' : 'cellOff', now: d.char(x.id).bold, to: want}); }
    const q = d.para(p.para); for (const k of ['line', 'align', 'left', 'indent', 'before', 'after']) put(k, q[k], v[k]);
    const x = !r.fixed && headOf(p, textOf(p, i)); if (!x) return; const h = heads.get(r.id) || heads.set(r.id, new Map()).get(r.id); h.set(x.k, (h.get(x.k) || 0) + 1); mine.push({i, id: r.id, ...x}); });
  for (const {i, id, k, m, one} of mine){ const best = form.heads?.[id]?.find(x => !!x.split('\n')[1] === one) || most(heads.get(id), one); if (best === k) continue; const [a, b, c] = best.split('\n'); found.push({i, id, key: 'head', now: m[0], to: a + (one ? b : m[2]) + c}); }
  return {found, tally, heads};
}

/* ── 양식 ── */
const COLS = [['font', '글꼴'], ['size', '크기(pt)', 1, 200, .5], ['bold', '굵기'], ['ratio', '장평(%)', 50, 200, 1], ['spacing', '자간(%)', -50, 50, 1], ['line', '줄간격(%)', 0, 500, 5],
  ['align', '정렬'], ['left', '왼쪽여백(pt)', 0, 500, .5], ['indent', '첫 줄(pt)', -500, 500, .5], ['before', '문단 위(pt)', 0, 500, .5], ['after', '문단 아래(pt)', 0, 500, .5]];
const ALIGNS = {'': '유지', JUSTIFY: '양쪽', LEFT: '왼쪽', CENTER: '가운데', RIGHT: '오른쪽', DISTRIBUTE: '배분', DISTRIBUTE_SPACE: '나눔'}, BOLD = {'': '유지', on: '굵게', off: '보통'};
const rule = (id, name, marks, font, size, bold, line, more) => ({id, name, marks, fixed: marks === null, font, size, bold, ratio: 100, spacing: 0, line, align: '', left: '', indent: '', before: '', after: '', ...more});
const LINE = 150; // 기준 문서(5쪽)와 쪽수가 같게 유지되는 값
const noPage = () => ({top: '', bottom: '', left: '', right: '', header: '', footer: ''});
const PRESETS = {
  week: {name: '주간업무 보고', info: '제33회 주간업무 점검회의 자료 기준 — Ⅰ. 헤드라인 16 · 1. 휴먼명조 15 굵게 · ○/- 휴먼명조 14 · ※ 중고딕 12 · 표 맑은 고딕 11 · ○ 뒤 (소제목) 굵게 · 표의 제목 칸과 합계 굵게', form: () => ({version: 3, title: false, table: false, small: false, even: true,
    page: {top: 18, bottom: 10, left: 18, right: 18, header: 10.2, footer: 13.6}, rules: [
    rule('r0', '팀명 【 】', '【', '휴먼명조', 20, 'on', LINE, {align: 'LEFT'}),
    rule('r1', '장 제목', 'Ⅰ.', 'HY헤드라인M', 16, 'on', LINE),
    rule('r2', '<업무>', '< 〈', 'HY헤드라인M', 14, 'off', LINE),
    rule('r3', '단위 표시', '(단위)', '한양중고딕', 11, 'off', 110, {align: 'RIGHT'}),
    rule('r4', '1. 항목', '1.', '휴먼명조', 15, 'on', LINE),
    rule('r5', '○ 항목', '○ ◯ ◦ ㅇ o', '휴먼명조', 14, 'off', LINE, {label: 'on'}),
    rule('r6', '- 항목', '- – ― ·', '휴먼명조', 14, 'off', LINE),
    rule('r7', '※ 참고', '※ *', '한양중고딕', 12, 'off', LINE),
    rule('title', '제목', null, 'HY헤드라인M', 18, 'on', LINE, {align: 'CENTER'}),
    rule('body', '그 외 본문', null, '휴먼명조', 14, '', LINE),
    rule('table', '표 안', null, '맑은 고딕', 11, '', 120, {cells: 'on'})]})},
  general: {name: '일반 보고서', info: '흔히 쓰는 보고서 예시 — 제목 헤드라인 22 · □ 헤드라인 16 · ○/- 휴먼명조 15 · ※ 중고딕 13 (공식 양식 아님)', form: () => ({version: 3, title: true, table: false, small: false, even: true, page: noPage(), rules: [
    rule('title', '제목', null, 'HY헤드라인M', 22, 'off', 160, {align: 'CENTER'}),
    rule('r1', '장 제목', 'Ⅰ.', 'HY헤드라인M', 18, 'off', 160),
    rule('r2', '□ 항목', '□ ■ ❏ ❑', 'HY헤드라인M', 16, 'off', 160),
    rule('r3', '○ 항목', '○ ◯ ◦ ㅇ o', '휴먼명조', 15, '', 160),
    rule('r4', '- 항목', '- – ― ·', '휴먼명조', 15, '', 160),
    rule('r5', '※ 참고', '※ *', '한양중고딕', 13, '', 160),
    rule('r6', '번호 항목', '1. 가. 1) 가) (1) (가) ①', '휴먼명조', 15, '', 160),
    rule('body', '그 외 본문', null, '휴먼명조', 15, '', 160),
    rule('table', '표 안', null, '맑은 고딕', '', '', '', {ratio: '', spacing: ''})]})}};
const FONTS = ['HY헤드라인M', '휴먼명조', '한양중고딕', '한양신명조', '맑은 고딕', '함초롬바탕', '함초롬돋움', '바탕', '돋움', '굴림', '궁서', '나눔고딕', '나눔명조', 'HY견고딕', 'HY울릉도M', 'KoPub돋움체 Medium', 'KoPub바탕체 Medium'];
function check(f){
  if (!f || !Array.isArray(f.rules) || !['title', 'body', 'table'].every(id => f.rules.some(r => r.id === id))) throw Error('이 프로그램의 양식 파일이 아닙니다.');
  const s = v => has(v) ? String(v).slice(0, 100) : '', num = (v, lo, hi) => has(v) && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : '', o = {version: 3, title: !!f.title, table: !!f.table, small: f.small !== false, even: !!f.even, page: {}, rules: []}, old = !(f.version >= 2), t0 = f.rules.find(r => r.id === 'table'), bare = old && !['size', 'ratio', 'spacing', 'line'].some(k => has(t0[k])); // 예전에 저장한 양식: 표 안 값과 소제목 굵게를 채운다
  for (const k in PAGE) o.page[k] = num(f.page?.[k], 0, 200);
  f.rules.forEach((r, i) => { const fixed = ['title', 'body', 'table'].includes(r.id), q = {id: fixed ? r.id : 'r' + i, name: s(r.name), fixed, marks: fixed ? null : s(r.marks)};
    for (const [k, , lo, hi] of COLS) q[k] = lo === undefined ? s(r[k]) : num(r[k], lo, hi); if (!(q.bold in BOLD)) q.bold = ''; if (!(q.align in ALIGNS)) q.align = ''; if (bare && r.id === 'table') Object.assign(q, {size: 11, ratio: 100, spacing: 0, line: 120}); if (old ? q.marks?.includes('○') : r.label) q.label = old || r.label === 'on' ? 'on' : 'off'; if (r.id === 'table' && (!(f.version >= 3) || r.cells)) q.cells = r.cells === 'off' ? 'off' : 'on'; o.rules.push(q); });
  if (f.heads && typeof f.heads === 'object'){ o.heads = {}; f.rules.forEach((r, i) => { const h = f.heads[r.id]; if (Array.isArray(h)) o.heads[o.rules[i].id] = h.filter(x => /^[ \t\u3000]{0,40}\n.?\n[ \t\u3000]{0,20}$/.test(x)); }); } if (f.name) o.name = s(f.name);
  return o;
}
return {fit, labelOf, odd, learn, headOf, HEAD, open, classify, smallRuns, apply, extract, check, rule, has, PRESETS, PAGE, COLS, ALIGNS, BOLD, FONTS};
})();
