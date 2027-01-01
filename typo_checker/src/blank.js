// 빈 양식 만들기: 보고서에서 구분마다 대표 문단을 하나씩 골라 글만 비운다. HWPX만 다룬다(HWP는 먼저 HWPX로 바꿔서 넣는다).
Form.blank = (() => {
'use strict';
const {has, COLS} = Form, raw = typeof Saver !== 'undefined' ? Saver.raw : require('./save.js').raw;
const kids = (e, n) => [...e.children].filter(c => c.localName === n), all = (e, n) => [...e.getElementsByTagNameNS('*', n)], SPACE = /^(tab|nbSpace|fwSpace|lineBreak)$/;
const size = n => n.nodeType === 3 ? n.data.length : 1, NUMBER = /^[\s\d,.%()△▲+\-–:/]*$/, WORD = /[\p{L}]/u, deep = e => all(e, 't').map(t => t.textContent).join('');
const swap = (e, f) => { for (const t of all(e, 't')) for (const n of t.childNodes) if (n.nodeType === 3) n.data = f(n.data); }, wipe = e => swap(e, () => ''), digits = e => swap(e, s => s.replace(/\d/g, ' '));
function clean(e){ // 줄 위치, 구역 정보, 메모·각주·누름틀·책갈피·변경 기록, 그림 설명(파일 경로가 들어 있다)을 뺀다
  for (const n of ['linesegarray', 'secPr', 'shapeComment']) for (const x of all(e, n)) n === 'shapeComment' ? x.textContent = '' : x.remove();
  for (const x of all(e, 'ctrl')) if (![...x.children].some(c => /^(header|footer|pageNum|newNum|pageHiding)$/.test(c.localName))) x.remove();
  for (const t of all(e, 't')) for (const n of [...t.childNodes]) if (n.nodeType === 4) n.replaceWith(n.data); else if (n.nodeType === 1 && !SPACE.test(n.localName)) n.replaceWith(...n.childNodes);
  return e;
}
function cut(e, n, id){ // 앞 n글자(기호)만 남기고, 이어서 글을 칠 자리에 본문 글자 모양을 둔다
  for (const r of kids(e, 'run')){ for (const c of [...r.children]) if (c.localName !== 't') c.remove(); else for (const x of [...c.childNodes]){ const k = size(x); if (n <= 0) x.remove(); else if (k > n) x.data = x.data.slice(0, n); n -= k; } if (!kids(r, 't').some(t => t.childNodes.length)) r.remove(); }
  const ns = e.namespaceURI, pre = e.prefix ? e.prefix + ':' : '', r = e.ownerDocument.createElementNS(ns, pre + 'run'); r.setAttribute('charPrIDRef', id); r.append(e.ownerDocument.createElementNS(ns, pre + 't')); e.append(r);
  let seen = false; swap(e, s => s.replace(/\d+/g, () => seen ? '' : (seen = true, '1')).replace(/[가-하](?=[.)])/, '가').replace(/[①-⑳]/, '①').replace(/[㉮-㉻]/, '㉮')); return e;
}
function cells(tbl, front){ // 숫자가 나오기 전 줄과 왼쪽 이름 칸은 두고 나머지 칸을 비운다
  const rows = kids(tbl, 'tr').map(r => kids(r, 'tc')), num = c => /\d/.test(deep(c)) && NUMBER.test(deep(c)), start = rows.findIndex(r => r.some(num)); if (start < 0 && !front) return false;
  rows.forEach((r, y) => { const at = r.findIndex(num); r.forEach((c, x) => { const t = deep(c).trim(); if (front && start < 0){ if (t.length > 40) wipe(c); else digits(c); } else if (y >= start && (at < 0 ? x > 0 : x >= at) || num(c) || t.length > 40) wipe(c); }); }); return true;
}
return async function blank(u, base, out = new Set()){ // out: 지울 글. → {bytes, form, used, left, diff}
  const d = await Form.open(u), {form} = Form.learn(d, base), cls = Form.classify(d, form), {zip, head, secs} = d.x, by = new Map(form.rules.map(r => [r.id, r])), list = d.list.map((p, i) => ({p, c: cls[i]})).filter(({p}) => !p.deep);
  const TOP = ['r0', 'r1', 'r2'], isItem = c => by.has(c) && !by.get(c).fixed && !TOP.includes(c) && c !== 'r3', start = list.findIndex(x => TOP.includes(x.c) || isItem(x.c));
  if (start < 0 || !list.some(x => isItem(x.c))) throw Object.assign(Error('1. ○ - 같은 기호로 나눈 항목을 찾지 못해 빈 양식을 만들 수 없습니다.'), {plain: true});
  const main = p => p.runs.reduce((a, b) => b.text.trim().length > a.text.trim().length ? b : a), lead = p => p.bullet ? 0 : (Form.HEAD.exec(p.text) || /^[\s\u3000]*\S[\s\u3000]*/.exec(p.text) || [''])[0].length;
  const looks = new Map(all(head.dom, 'charPr').map(c => [c.getAttribute('id'), [c.getAttribute('textColor'), c.getAttribute('shadeColor'), kids(c, 'underline')[0]?.getAttribute('type'), kids(c, 'strikeout')[0]?.getAttribute('shape'), kids(c, 'italic').length].join()])), paint = p => looks.get(main(p).id); // 색·밑줄
  const usual = id => { const n = new Map(); for (const x of list) if (x.c === id) n.set(paint(x.p), (n.get(paint(x.p)) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const best = id => { const r = by.get(id), hs = form.heads[id], plain = usual(id); return list.filter(x => x.c === id).map(({p}) => { const v = {...d.char(main(p).id), ...d.para(p.para)}, h = Form.headOf(p, p.text, true); let bad = 0; for (const [k] of COLS) if (has(r[k]) && v[k] !== r[k]) bad++;
    if (hs && h && !hs.includes(h.k)) bad++; if (paint(p) !== plain) bad += 20; if (!has(r.spacing) && v.spacing) bad += .5; if (!r.bold && v.bold === 'on') bad += .5; if (!has(r.indent) && v.indent) bad += .25; return {p, bad}; }).sort((a, b) => a.bad - b.bad)[0]?.p; };
  const made = [], put = e => { clean(e); e.setAttribute('pageBreak', '0'); e.setAttribute('columnBreak', '0'); made.push(e); return e; }, used = [], note = id => { const n = by.get(id).name; if (!used.includes(n)) used.push(n); };
  const empty = x => x && x.p.where === 'body' && !x.p.text.trim() && !x.p.bullet && !kids(x.p.el, 'run').some(r => [...r.children].some(c => !/^(t|secPr|ctrl)$/.test(c.localName))), after = p => { const x = list[list.findIndex(x => x.p === p) + 1]; if (empty(x)){ const e = put(x.p.el.cloneNode(true)); wipe(e); } };
  const top = (p, id) => { const e = put(p.el.cloneNode(true)); note(id); if (id === 'r1') digits(e); else { let n = 0; swap(e, s => s.replace(/[^【】<>〈〉《》]/g, c => !n && !/\S/.test(c) ? c : n++ < 8 ? ' ' : '')); } after(p); };
  // 첫 항목 앞(제목·부서명·결재란)은 모양을 살리되 숫자와 긴 글은 비운다
  for (const {p, c} of list.slice(0, Math.min(start, 30))){ const e = put(p.el.cloneNode(true)), brk = p.el.getAttribute('pageBreak'); if (brk) e.setAttribute('pageBreak', brk); const ts = all(e, 'tbl'); if (ts.length) for (const t of ts) cells(t, true); else if (/@/.test(p.text) || p.text.trim().length > (c === 'body' ? 25 : 40) || c === 'body' && /[다요까]\s*[.?]?\s*$/.test(p.text)) wipe(e); else digits(e); }
  const order = TOP.filter(id => by.has(id) && list.some(x => x.c === id)).sort((a, b) => list.findIndex(x => x.c === a) - list.findIndex(x => x.c === b)), cut1 = order.indexOf('r1'), late = id => id === 'r7' || by.get(id).marks.includes('☞');
  const types = [...new Set(list.filter(x => isItem(x.c)).map(x => x.c))].sort((a, b) => late(a) - late(b));
  const teams = list.flatMap((x, i) => x.c === 'r0' ? [i] : []), scope = order[0] === 'r0' && teams[1] ? list.slice(0, teams[1]) : list, seen = new Set(), chapters = scope.filter(x => { const k = x.p.text.replace(/[\s\d]/g, ''); return x.c === 'r1' && !seen.has(k) && seen.add(k); });
  const body = first => { for (const id of types){ const p = best(id); note(id); cut(put(p.el.cloneNode(true)), lead(p), main(p).id); }
    if (!first) return; const ti = list.findIndex(({p}, i) => i >= start && all(p.el, 'tbl').some(t => { const c = t.cloneNode(true); return cells(c); })); if (ti < 0) return;
    if (by.has('r3') && list.some(x => x.c === 'r3')){ const p = best('r3'); digits(put(p.el.cloneNode(true))); note('r3'); }
    const e = put(list[ti].p.el.cloneNode(true)); for (const r of kids(e, 'run')) for (const t of kids(r, 't')) t.replaceChildren(); for (const t of all(e, 'tbl')) cells(t) || wipe(t); used.push('표'); after(list[ti].p); };
  for (const id of cut1 < 0 ? order : order.slice(0, cut1)) top(best(id), id);
  if (cut1 < 0) body(true); else chapters.forEach((x, i) => { top(x.p, 'r1'); for (const id of order.slice(cut1 + 1)) top(best(id), id); body(!i); });
  // 구역 정보(용지·여백)와 머리말·꼬리말·쪽 번호는 첫 문단에 모은다
  const s0 = secs[0], root = s0.dom.documentElement, src = all(s0.dom, 'secPr')[0]?.parentElement;
  if (src){ const r = src.cloneNode(true); for (const c of [...r.children]) if (c.localName !== 'secPr' && !(c.localName === 'ctrl' && kids(c, 'colPr').length)) c.remove();
    const kinds = new Set(made.flatMap(e => all(e, 'ctrl')).map(c => c.firstElementChild.localName)); for (const c of all(s0.dom, 'ctrl')){ const k = c.firstElementChild?.localName; if (/^(header|footer|pageNum)$/.test(k) && !kinds.has(k)){ kinds.add(k); r.append(clean(c.cloneNode(true))); } } made[0].prepend(r); }
  for (const e of kids(root, 'p')) e.remove(); made.forEach((e, i) => { e.setAttribute('id', i); root.append(e); });
  // 남은 글: 고른 것은 지우고 나머지는 알려 준다
  const left = [], own = p => kids(p, 'run').flatMap(r => kids(r, 't')); for (const p of all(root, 'p')){ const t = own(p).map(t => t.textContent).join('').trim(); if (!WORD.test(t.replace(/^\s*[ㅇo가][.)]?\s*$/, '').replace(/[Ⅰ-Ⅻ]/g, ''))) continue; if (!left.includes(t)) left.push(t); if (!out.has(t)) continue;
    let keep = (/^\s*[Ⅰ-Ⅻ][\s.]*/.exec(own(p).map(t => t.textContent).join('')) || [''])[0].length; for (const x of own(p)) for (const n of x.childNodes) if (n.nodeType === 3){ const k = n.data.length; n.data = n.data.slice(0, Math.max(0, keep)); keep -= k; } }
  // 숨은 정보: 글 뺀 나머지 구역, 안 쓰는 그림, 미리보기, 저장자·제목, 바꾼 이력
  const text = async f => new TextDecoder().decode(await raw.unzip(f)), xml = async f => new DOMParser().parseFromString(await text(f), 'application/xml'), save = async (f, dom) => raw.rezip(f, new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>' + new XMLSerializer().serializeToString(dom.documentElement)));
  for (const n of ['trackChanges', 'trackChangeAuthors']) for (const e of all(head.dom, n)) e.remove(); for (const e of all(head.dom, 'linkinfo')) e.setAttribute('path', ''); for (const e of all(head.dom, 'beginNum')) e.setAttribute('page', '1'); head.dom.documentElement.setAttribute('secCnt', '1');
  const masters = new Set(all(root, 'masterPage').map(e => e.getAttribute('idRef'))), hpf = zip.find(f => f.name === 'Contents/content.hpf'), pack = hpf && await xml(hpf), parts = [root, head.dom.documentElement], keep = new Set(['mimetype', 'version.xml', 'settings.xml', 'META-INF/container.xml', 'META-INF/container.rdf', 'META-INF/manifest.xml', 'Preview/PrvText.txt', 'Contents/content.hpf', head.f.name, s0.f.name]);
  const href = e => e.getAttribute('href').replace(/^\//, ''), goods = pack ? all(pack, 'item') : []; for (const e of goods) if (masters.has(e.getAttribute('id'))){ const f = zip.find(f => f.name === href(e) || f.name === 'Contents/' + href(e)); if (!f) continue; const m = await xml(f); clean(m.documentElement); wipe(m.documentElement); await save(f, m); parts.push(m.documentElement); keep.add(f.name); }
  const refs = new Set(parts.flatMap(e => [e, ...e.getElementsByTagName('*')]).map(e => e.getAttribute('binaryItemIDRef')).filter(Boolean)); for (const f of zip) if (/^BinData\/./.test(f.name) && (goods.some(e => refs.has(e.getAttribute('id')) && href(e) === f.name) || refs.has(f.name.slice(8).replace(/\.[^.]*$/, '')))) keep.add(f.name);
  const files = zip.filter(f => keep.has(f.name)), stays = n => files.some(f => f.name === n || f.name === 'Contents/' + n);
  if (pack){ for (const e of goods) if (!stays(href(e))){ for (const r of all(pack, 'itemref')) if (r.getAttribute('idref') === e.getAttribute('id')) r.remove(); e.remove(); } for (const e of all(pack, 'title')) e.textContent = ''; for (const e of all(pack, 'meta')) if (!/^(content|language)$/i.test(e.getAttribute('name'))) e.textContent = ''; await save(hpf, pack); }
  for (const f of files){ if (f.name === 'Preview/PrvText.txt') await raw.rezip(f, new TextEncoder().encode('빈 양식')); if (f.name === 'settings.xml'){ const s = await xml(f); for (const e of all(s, 'CaretPosition')) for (const k of ['listIDRef', 'paraIDRef', 'pos']) e.setAttribute(k, '0'); await save(f, s); }
    if (f.name === 'META-INF/container.rdf'){ const r = await xml(f); for (const e of [...r.documentElement.children]){ const n = [e.getAttribute('rdf:about'), ...[...e.children].map(c => c.getAttribute('rdf:resource'))].find(x => /^Contents\//.test(x || '')); if (n && !stays(n)) e.remove(); } await save(f, r); } }
  zip.splice(0, zip.length, ...files); secs.length = 1;
  // 대표 문단이 가장 많이 쓴 값과 다르면 그 값으로 맞추고, 만든 양식을 다시 읽어 규칙이 같은지 본다
  const {bytes} = await Form.apply(await d.bytes(), {...form, title: false, table: false, page: {}, rules: form.rules.filter(r => !r.fixed)}, {}), back = Form.learn(await Form.open(bytes), base).form, diff = [];
  for (const r of form.rules){ if (r.fixed || !used.includes(r.name)) continue; const q = back.rules.find(x => x.id === r.id); for (const [k, n] of COLS) if (has(r[k]) && k !== 'indent' && q?.[k] !== r[k] && !(k === 'bold' && r.bold === 'off')) diff.push(`${r.name} ${n} ${r[k]}→${q?.[k] ?? '없음'}`); }
  return {bytes, form, used, left, diff};
};
})();
