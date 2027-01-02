// 표 계산 확인: 합계·소계, 비율, 금주·누계·대상, 접수·처리·처리 중, 결정−환수=미환수처럼 칸끼리 맞아야 하는 관계를 본다.
const Calc = (() => {
'use strict';
const real = x => !!x && !!x.n && !x.n.blank;
const flat = s => s.replace(/[\s\u3000]+/g, ''), noParen = s => flat(s).replace(/[(（\[][^()（）\[\]]*[)）\]]/g, '').replace(/[①-⑳※*]/g, '');
const isTotal = s => /(^|[^가-힣]|[가-힣])(합계|소계|총계|총합|합산)$|^계$|^총?계$/.test(noParen(s)), isRate = s => /율|률|비중|비율|%|퍼센트/.test(flat(s));
const APART = /누계|누적|전년|전월|전주|전기|대비|증감|목표|평균|단가|순위|율|률|비중|%|비고|연번|번호/; // 더하는 항목이 아닌 줄
function num(s){ // 칸의 글 → 숫자. 빈칸·줄표는 0, 숫자가 아니면 null
  const t = flat(s); if (!t || /^[-–—―‐－ㆍ·]+$/.test(t)) return {v: 0, blank: true, dec: 0};
  const m = /^([△▲▽▼\-–−－+]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|명|건|원|개|천원|백만원|억원|개소|회|대|호|점|㎡|kg|시간|일)?(?:[(（][^()（）]*[)）])?$/.exec(t); if (!m) return null;
  const v = +(m[2].replace(/,/g, '') + (m[3] || '')); return {v: m[1] && m[1] !== '+' ? -v : v, dec: m[3] ? m[3].length - 1 : 0, pct: m[4] === '%', raw: (m[2] + (m[3] || ''))};
}
const show = (v, dec, like) => { const s = Math.abs(v).toFixed(dec), [a, b] = s.split('.'), c = /,/.test(like || '') || Math.abs(v) >= 1000 && !/^\d{4,}/.test(like || '') ? a.replace(/\B(?=(\d{3})+$)/g, ',') : a; return (v < 0 ? '-' : '') + c + (b ? '.' + b : ''); };
const BIG = /(천|만|억|조)\s*(원|명|건|달러|톤|불)|천\$|백만\$|톤|USD/;
function nested(own){ // 이름 없는 중간 합계가 항목 사이에 섞여 있는가
  const v = own.map(x => x.n.v); return v.some((x, i) => { if (!x) return false; let s = 0; for (let k = i + 1; k < v.length; k++){ s += v[k]; if (k > i + 1 && Math.abs(s - x) <= 1 && v.slice(i + 1, k + 1).filter(Boolean).length > 1) return true; } return false; });
}
const WEEK = /^(금주|금회|이번주)(실적|건수|분)?$/, CUM = /^(누계|누적)(실적|건수|분)?$/, GOAL = /^(대상|목표|총대상)(자|인원|건수|자수)?$/;
const RECV = /^(지급)?(접수|신청)(건수)?$/, DONE = /^(처리|결정|지급|완료|처리완료|처리건수)$/, PEND = /^(처리중|진행중|심사중|대기|미처리|미결)$/;
const good = (out, what, n = 1) => { if (n) out.ok[what] = (out.ok[what] || 0) + n; };
function add(out, x, what, why, want = '', calc){ const o = out.get(x); if (!o) out.set(x, {cell: x, now: x.n.raw, want, why, what, calcs: calc ? [calc] : []}); else if (!o.why.includes(why)){ o.why += ' 또한 ' + why; if (calc) o.calcs.push(calc); } }
const row = (op, name, x) => ({op, name, text: x.n.blank ? '0' : show(x.n.v, x.n.dec, x.n.raw), cell: x});
function flow(m, top, left, out){ // m[줄][칸]. 줄 제목·칸 제목의 이름으로 맞아야 하는 관계를 찾는다
  const uniq = a => a.filter((x, i) => x && flat(x.text) && a.indexOf(x) === i), nm = x => noParen(x.text), W = m[0].length, f = x => show(x.n.v, x.n.dec, x.n.raw), last = p => p.length ? nm(p.at(-1)) : '';
  const lines = [], cols = []; for (let r = top; r < m.length; r++) lines.push({r, p: uniq(Array.from({length: left}, (_, c) => m[r][c]))}); for (let c = left; c < W; c++) cols.push({c, p: uniq(Array.from({length: top}, (_, r) => m[r][c]))});
  const title = q => q.p.map(nm).join(' '), mate = (l, re) => lines.find(x => x !== l && re.test(last(x.p)) && x.p.length === l.p.length && x.p.slice(0, -1).every((y, i) => y === l.p[i])), cums = lines.filter(l => CUM.test(last(l.p)));
  for (const l of cums){ const w = mate(l, WEEK), g = mate(l, GOAL); for (const q of cols){ const y = m[l.r][q.c]; if (!real(y) || y.n.pct || isRate(title(q))) continue; const name = title(q) || '누계';
    const x = w && m[w.r][q.c]; if (x && x !== y && x.n && !x.n.pct){ out.pairs.push({cell: y, week: x.n.v, cum: y.n.v, key: [...l.p.slice(0, -1).map(nm), ...q.p.map(nm)].join('|'), name}); if (x.n.v > y.n.v) add(out, y, '금주·누계', `${name}: 누계 ${f(y)} < 금주 ${f(x)}. 누계에는 금주가 들어 있어야 합니다.`, '', {rows: [row('', '금주', x), row('', '누계', y)], note: '누계가 금주보다 적습니다. 누계에는 금주가 들어 있어야 합니다.'}); else good(out, '금주·누계'); }
    const z = g && m[g.r][q.c]; if (real(z) && z !== y && !z.n.pct){ if (y.n.v > z.n.v) add(out, y, '대상·누계', `${name}: 누계 ${f(y)} > 대상 ${f(z)}. 누계는 대상보다 많을 수 없습니다.`, '', {rows: [row('', '대상', z), row('', '누계', y)], note: '누계가 대상보다 많습니다.'}); else good(out, '대상·누계'); } } }
  const over = [], stay = [], walk = (list, k) => { const kids = []; for (const q of list){ const h = q.p[k]; if (!h) continue; const o = kids.find(x => x.h === h); o ? o.list.push(q) : kids.push({h, list: [q]}); }
    const find = re => kids.filter(x => re.test(nm(x.h))), one = x => { const t = x.list.find(q => isTotal(last(q.p))); return t ? [t] : x.list.filter(q => !APART.test(last(q.p))); }, [a, d, p] = [find(RECV), find(DONE), find(PEND)], up = list[0].p.slice(0, k).map(nm).join(' ');
    if (a.length === 1 && d.length === 1 && a[0].list.length === 1){ const A = a[0].list[0].c, D = one(d[0]).map(q => q.c), P = p.length === 1 && p[0].list.length === 1 ? p[0].list[0].c : -1, res = [];
      for (const l of cums.length ? cums : P >= 0 ? lines : []){ const x = m[l.r][A], ds = D.map(c => m[l.r][c]), z = P >= 0 && m[l.r][P]; if (!real(x) || x.n.pct || !ds.length || ds.some(y => !y?.n || y === x || y.n.pct) || !ds.some(real)) continue; const sum = ds.reduce((s, y) => s + y.n.v, 0);
        if (P >= 0){ if (z?.n && z !== x && !ds.includes(z)) res.push({x, ok: sum + z.n.v === x.n.v, want: show(sum + z.n.v, 0, x.n.raw), calc: {rows: [...ds.map((y, i) => row(i ? '+' : '', title(cols.find(q => q.c === D[i])).split(' ').pop() || nm(d[0].h), y)), row('+', nm(p[0].h), z)], label: '더한 값', v: sum + z.n.v, want: show(sum + z.n.v, 0, x.n.raw), now: x.n.raw, name: '접수', note: '접수는 처리한 건과 처리 중인 건을 더한 값이어야 합니다. 지난해에서 넘어온 건이 있으면 다를 수 있습니다.'}, why: `${up ? up + ': ' : ''}접수 ${f(x)}인데 ${nm(d[0].h)} ${ds.map(f).join(' + ')}에 ${nm(p[0].h)} ${f(z)}까지 더하면 ${show(sum + z.n.v, 0, x.n.raw)}입니다. 지난해에서 넘어온 건이 없다면 잘못된 숫자입니다.`}); }
        else if (sum > x.n.v) over.push({x, sum, ds, name: up || nm(d[0].h), done: nm(d[0].h), y: ds.find(real), t: `${up ? up + ' ' : ''}${nm(d[0].h)} ${show(sum, 0, x.n.raw)} > 접수 ${f(x)}`}); else good(out, '접수·처리');
        if (P < 0 && ds.length === 1) for (const s of lines.filter(q => PEND.test(last(q.p)) && q.p.length === l.p.length && q.p.slice(0, -1).every((y, i) => y === l.p[i]))){ const v = m[s.r][A]; if (real(v) && v === m[s.r][D[0]]) stay.push({v, d: x.n.v - sum, calc: {rows: [row('', '접수', x), row('-', nm(d[0].h), ds[0])], label: '뺀 값', v: x.n.v - sum, want: show(x.n.v - sum, 0, x.n.raw), now: v.n.raw, name: last(s.p)}, why: `${up ? up + ': ' : ''}${last(s.p)} ${f(v)}인데 접수 ${f(x)}에서 ${nm(d[0].h)} ${f(ds[0])} 건을 빼면 ${show(x.n.v - sum, 0, x.n.raw)}입니다.`}); } }
      const fine = res.filter(y => y.ok).length; if (cums.length || fine && fine > res.length - fine){ good(out, '접수·처리', fine); for (const y of res) if (!y.ok) add(out, y.x, '접수·처리', y.why, '', y.calc); } }
    for (const no of kids){ const base = /^미(.{1,8})$/.exec(nm(no.h))?.[1], sub = base && kids.find(x => nm(x.h) === base), rest = sub ? kids.filter(x => x !== no && x !== sub && !isTotal(x.h.text) && !isRate(x.h.text)) : []; if (rest.length !== 1) continue; const all = rest[0], tail = q => q.p.slice(k + 1).map(nm).join('|'); // 결정액 − 환수액 = 미환수액
      for (const l of lines) for (const q of no.list){ const at = o => o.list.find(y => tail(y) === tail(q)), A = at(all), B = at(sub); if (!A || !B || isRate(title(l))) continue; const x = m[l.r][q.c], y = m[l.r][A.c], z = m[l.r][B.c]; if (!x?.n || !y?.n || !z?.n || !real(y) || x === y || y === z || x.n.pct) continue; const v = y.n.v - z.n.v, mark = real(x) ? x : y;
        if (Math.abs(v - x.n.v) > (out.round ? 1 : 0) + 1e-7) add(out, mark, '차액', `${title(q)} ${f(x)}인데 계산하면 ${show(v, y.n.dec, y.n.raw)}입니다. (${nm(all.h)} ${f(y)} - ${nm(sub.h)} ${f(z)})`, mark === x ? show(v, y.n.dec, y.n.raw) : '', {rows: [row('', nm(all.h), y), row('-', nm(sub.h), z)], label: '뺀 값', v, want: show(v, y.n.dec, y.n.raw), now: x.n.raw || '0', name: nm(no.h)}); else good(out, '차액'); } }
    for (const x of kids) if (x.list.length > 1) walk(x.list, k + 1); };
  if (top) walk(cols, 0);
  if (over.length) add(out, over[0].y, '접수·처리', `누계에서 처리한 건이 접수보다 많습니다(${over.map(x => x.t).join(', ')}). 지난해 접수한 건이 들어 있으면 맞는 숫자입니다.`, '', {rows: over.map(o => ({op: '', name: `${o.name}: ${o.done} ${show(o.sum, 0, o.x.n.raw)} - 접수 ${f(o.x)}`, text: `${show(o.sum - o.x.n.v, 0, o.x.n.raw)} 많음`, cell: o.ds.find(real)})), note: '처리한 건이 접수보다 많습니다. 지난해 접수한 건이 들어 있으면 맞는 숫자입니다.'});
  { const fine = stay.filter(x => x.d === x.v.n.v).length; if (fine > 1 && fine > stay.length - fine){ good(out, '접수·처리', fine); for (const x of stay) if (x.d !== x.v.n.v) add(out, x.v, '접수·처리', x.why, '', x.calc); } }
  for (const q of cols){ const t = q.p.at(-1) && /[(（]([①-⑳][①-⑳+＋]*)[)）]/.exec(flat(q.p.at(-1).text)); if (t) for (const l of lines){ const x = m[l.r][q.c]; if (real(x)) out.marks.push({key: [...q.p.slice(0, -1).map(nm), t[1].replace(/＋/g, '+'), title(l)].join('|'), name: `${title(q)} ${title(l)}`.trim(), cell: x}); } }
}
function frame(cells){ // 칸 목록 → 줄·칸 표와 제목 줄 수(top), 이름 칸 수(left)
  const R = Math.max(...cells.map(x => x.r + x.rs)), C = Math.max(...cells.map(x => x.c + x.cs)); if (R < 2 || C < 2 || R * C > 4000) return null;
  const g = Array.from({length: R}, () => Array(C).fill(null)); for (const x of cells){ x.n = num(x.text); for (let r = x.r; r < x.r + x.rs; r++) for (let c = x.c; c < x.c + x.cs; c++) if (g[r]) g[r][c] = x; }
  const T = Array.from({length: C}, (_, c) => g.map(row => row[c]));
  // 머리 줄 수: 숫자가 절반 이상(또는 min개 이상)인 첫 줄 앞까지. 2026 같은 연도는 제목으로 본다
  const val = x => real(x) && !/^(19|20)\d\d$/.test(flat(x.text)), lead = (m, min) => { for (let i = 0; i < m.length; i++){ const a = [...new Set(m[i])].slice(1).filter(x => x && x.text.trim()); if (a.length && a.some(val) && (a.filter(x => x.n).length * 2 >= a.length || a.filter(val).length >= min)) return i; } return 0; };
  const top = lead(g, 2); let left = lead(T.map(col => [null, ...col.slice(top)])); if (!top && !left) return null;
  { const k = T[left]?.slice(top).map(x => x?.n?.v).filter(v => v !== undefined); if (left < C - 1 && k?.length > 1 && k.slice(0, -1).every((v, i) => v === i + 1)){ const rest = lead(T.slice(left + 1).map(col => [null, ...col.slice(top)])); left += 1 + rest; } } // 연번
  return {g, T, top, left};
}
function thick(cells){ // 굵게 할 칸(제목 줄·이름 칸·합계)의 목록. 숫자 표가 아니면 null
  const f = frame(cells); if (!f) return null; const {g, left} = f, out = new Set(); let top = f.top; while (top > 1 && g[top - 1].slice(left).every(x => !x || x.n) && g[top - 1].slice(left).some(x => x && flat(x.text))) top--; // ‘-’만 적힌 줄은 제목이 아니다
  for (const x of cells) if (x.r < top || x.c < left || Array.from({length: top}, (_, r) => g[r][x.c]).some(y => y && isTotal(y.text)) || Array.from({length: left}, (_, c) => g[x.r][c]).some(y => y && isTotal(y.text))) out.add(x); return out;
}
function run(cells, unit = ''){ // unit: 표 둘레의 단위 표시. cells: [{r, c, rs, cs, text}] → [{cell, now, want, why}]
  const f = frame(cells); if (!f) return []; const {g, T, top, left} = f, out = new Map(); Object.assign(out, {ok: {}, pairs: [], marks: [], weekly: cells.some(x => WEEK.test(noParen(x.text))) && cells.some(x => CUM.test(noParen(x.text)))}); out.round = BIG.test(unit + cells.map(x => x.text.length < 40 ? x.text : '').join(' ')); // 큰 단위로 반올림한 표
  sums(g, T, top, left, out); sums(T, g, left, top, out); rates(g, top, left, out); rates(T, left, top, out); flow(g, top, left, out); flow(T, left, top, out);
  return Object.assign([...out.values()], {ok: out.ok, pairs: out.pairs, marks: out.marks});
}
function sums(m, t, top, left, out){ // m[줄][칸]. 칸 제목(위 top줄)에 합계가 있으면 줄마다 더해 본다
  if (!top) return; const W = m[0].length, path = c => Array.from({length: top}, (_, r) => m[r][c]), cols = []; for (let c = left; c < W; c++) cols.push({c, p: path(c)});
  const label = x => x ? x.text : '', lines = []; for (let r = top; r < m.length; r++) if (!isRate(Array.from({length: left}, (_, c) => label(m[r][c])).join(''))) lines.push(r);
  const done = new Set();
  for (const col of cols){ const k = col.p.findIndex(x => x && isTotal(x.text)); if (k < 0 || done.has(col.c)) continue; const head = col.p[k];
    const formula = /[(（]([①-⑳](?:[+＋\-－–−][①-⑳])+)[)）]/.exec(flat(head.text)); let tries = [], plain = true;
    if (formula){ const parts = [...formula[1].matchAll(/([+＋\-－–−]?)([①-⑳])/g)].map(x => ({s: /[-－–−]/.test(x[1]) ? -1 : 1, c: cols.find(q => q.p.some(y => y && y !== head && flat(y.text).includes(x[2]) && !/[+＋]/.test(y.text)))?.c})); if (parts.every(x => x.c !== undefined)) tries = [parts]; }
    if (!tries.length){
      const same = (q, z) => q.p.slice(0, k).every((x, i) => x === col.p[i] || i < k && x && col.p[i] && x.text === col.p[i].text && x === col.p[i]), below = q => q.p.slice(k + 1).filter((x, i, a) => x !== q.p[k] && x !== a[i - 1]).map(x => flat(label(x))).join('|'), mine = below(col), groups = [];
      for (const q of cols) if (same(q)){ const h = q.p[k]; if (groups.at(-1)?.h !== h) groups.push({h, list: []}); groups.at(-1).list.push(q); }
      const pick = x => { if (mine){ const y = x.list.find(q => below(q) === mine); return y ? [y.c] : null; } if (x.list.length === 1) return [x.list[0].c]; const sub = x.list.filter(q => q.p.slice(k + 1).some(y => y && isTotal(y.text))); return sub.length ? [sub[0].c] : x.list.map(q => q.c); };
      const at = groups.findIndex(x => x.h === head), tot = x => !!x.h && isTotal(x.h.text), use = l => { const o = []; for (const x of l){ if (!x.h || APART.test(noParen(x.h.text)) || !flat(x.h.text)) continue; const cs = pick(x); if (!cs) return null; o.push(...cs.map(c => ({s: 1, c}))); } return o.length > 1 ? o : null; };
      const N = groups.filter(x => !tot(x)); let a = at, b = at + 1; while (a > 0 && !tot(groups[a - 1])) a--; while (b < groups.length && !tot(groups[b])) b++;
      const others = groups.filter(x => tot(x) && x.h !== head); plain = !others.length;
      tries = [use(N), use(groups.slice(a, at)), use(groups.slice(at + 1, b)), ...(others.length > 1 ? [use(others)] : [])].filter(Boolean); }
    if (!tries.length) continue; let best = null;
    for (const parts of tries){ const res = []; for (const r of lines){ const x = m[r][col.c]; if (!real(x) || x.n.pct || res.some(y => y.x === x)) continue; const own = parts.map(q => m[r][q.c]); if (own.some(y => !y || !y.n || y === x || y.n.pct) || !own.some(real)) continue; const uniq = new Set(own); if (uniq.size < own.length) continue;
        const dec = Math.max(x.n.dec, ...own.map(y => y.n.dec)), sum = own.reduce((s, y, i) => s + y.n.v * parts[i].s, 0), tol = dec ? own.length * .5 * 10 ** -Math.min(x.n.dec, ...own.filter(real).map(y => y.n.dec)) : 0; res.push({r, x, sum, dec, own, parts, ok: Math.abs(sum - x.n.v) <= tol + 1e-7}); }
      const good = res.filter(y => y.ok).length; if (!best || good > best.good) best = {res, good, parts}; }
    const bad = best.res.filter(y => !y.ok && !(out.round && Math.abs(y.sum - y.x.n.v) <= Math.max(1, y.own.length / 2) * 10 ** -y.x.n.dec)); good(out, '합계', best.good); if (!bad.length || best.good < bad.length && !formula && bad.some(y => nested(y.own) || y.own.length > 11 && y.sum > y.x.n.v * 1.5)) continue; const line = y => y.own.map((o, i) => (i ? y.parts[i].s < 0 ? ' - ' : ' + ' : '') + show(o.n.v, o.n.dec, o.n.raw)).join('');
    const names = flat(noParen(head.text)) || '합계', under = noParen(col.p.at(-1)?.text || ''), place = y => [Array.from({length: left}, (_, c) => m[y.r][c]).filter((x, i, a) => x && flat(x.text) && a.indexOf(x) === i).map(x => noParen(x.text)).join(' '), names + (under && under !== names && !(y.x.cs > 1 || y.x.rs > 1) ? ' ' + under : '')].filter(Boolean).join(' '), short = y => y.parts.map(q => noParen(cols.find(o => o.c === q.c).p[k]?.text || '')), calcOf = y => { const a = short(y), full = y.parts.map(q => cols.find(o => o.c === q.c).p.filter((x, i, l) => x && flat(x.text) && l.indexOf(x) === i).map(x => noParen(x.text)).join(' ')), ns = a.every(Boolean) && new Set(a).size === a.length ? a : full;
      return {rows: y.own.map((o, i) => row(y.parts[i].s < 0 ? '-' : i ? '+' : '', ns[i] || '항목', o)), label: '더한 값', v: y.sum, want: show(y.sum, y.dec, y.x.n.raw), now: y.x.n.raw, name: place(y), note: '합계가 틀렸는지, 더한 항목 가운데 틀린 것이 있는지 원자료로 확인하세요.'}; },
      put = (y, want, why) => add(out, y.x, '합계', why, show(y.sum, y.x.n.dec, y.x.n.raw), calcOf(y));
    if (best.good >= bad.length || best.good + best.res.length - bad.length > bad.length || formula) for (const y of bad){ const gap = Math.abs(y.sum - y.x.n.v); put(y, show(y.sum, y.x.n.dec, y.x.n.raw), `${place(y)} ${show(y.x.n.v, y.x.n.dec, y.x.n.raw)}인데 항목을 더하면 ${show(y.sum, y.dec, y.x.n.raw)}입니다. (${line(y)}) ${gap <= y.own.length / 2 && Math.abs(y.x.n.v) >= 1000 ? '반올림해서 생긴 차이인지 확인하세요.' : '합계가 틀렸는지 항목이 틀렸는지 확인하세요.'}`); }
    else if (plain && out.weekly) for (const y of bad) put(y, '', `${place(y)} ${show(y.x.n.v, y.x.n.dec, y.x.n.raw)}인데 항목을 더하면 ${show(y.sum, y.dec, y.x.n.raw)}입니다. (${line(y)})${bad.length > 1 && y === bad[0] ? ' 이 표는 합계가 여러 곳 맞지 않습니다. 표에 없는 항목이 있거나 겹쳐 센 것인지도 확인하세요.' : ''}`); // 주간보고 표는 곳곳을 모두 알린다
    else if (plain){ if (!mark(done, cols, head)) continue; const y = bad[0]; put(y, '', `${place(y)} ${show(y.x.n.v, y.x.n.dec, y.x.n.raw)}인데 항목을 더하면 ${show(y.sum, y.dec, y.x.n.raw)}입니다. (${line(y)})${bad.length > 1 ? ` 이 표는 ${names}가 맞지 않는 곳이 많습니다(다른 곳: ${bad.slice(1, 6).map(z => `${show(z.x.n.v, z.x.n.dec, z.x.n.raw)}←${show(z.sum, z.dec, z.x.n.raw)}`).join(', ')}${bad.length > 6 ? ' 등' : ''}). 표에 없는 항목이 있거나 겹쳐 센 것인지 확인하세요.` : ' 확인하세요.'}`); }
  }
}
const mark = (done, cols, head) => { for (const q of cols) if (q.p.includes(head)) done.add(q.c); return true; }; // 같은 합계 제목 아래는 한 번만 알린다
function rates(m, top, left, out){ // m의 줄 제목(왼쪽)이 비율이면 어느 두 줄을 나눈 값인지 찾아 나머지를 확인한다
  if (!left) return; const name = r => Array.from({length: left}, (_, c) => m[r][c]?.text || '').join(' '), rows = []; for (let r = top; r < m.length; r++) rows.push(r);
  for (const r of rows){ if (!isRate(name(r))) continue; const cs = []; for (let c = left; c < m[0].length; c++) if (real(m[r][c]) && !cs.some(q => m[r][q] === m[r][c])) cs.push(c); if (cs.length < 3) continue; let best = null;
    for (const a of rows) for (const b of rows){ if (a === b || a === r || b === r || isRate(name(a)) || isRate(name(b))) continue; const res = []; for (const c of cs){ const x = m[a][c]?.n, y = m[b][c]?.n, z = m[r][c]; if (!x || !y || !y.v) continue; const v = x.v / y.v * 100, step = 10 ** -z.n.dec; res.push({z, v, ra: a, rb: b, a: m[a][c], b: m[b][c], ok: Math.abs(v - z.n.v) < step + 1e-9}); }
      const good = res.filter(q => q.ok && q.z.n.v !== 0 && q.z.n.v !== 100).length; if (!best || good > best.good) best = {good, res}; }
    if (!best || best.good < 2 || best.good < best.res.length * .6) continue;
    good(out, '비율', best.res.filter(q => q.ok).length);
    for (const q of best.res) if (!q.ok && !out.has(q.z)) out.set(q.z, {cell: q.z, now: q.z.n.raw, want: show(q.v, q.z.n.dec || 1, q.z.n.raw), why: `${flat(name(r))} ${q.z.n.raw}인데 계산하면 ${show(q.v, Math.max(1, q.z.n.dec))}%입니다. (${show(q.a.n.v, q.a.n.dec, q.a.n.raw)} ÷ ${show(q.b.n.v, q.b.n.dec, q.b.n.raw)})`, what: '비율', calcs: [{rows: [row('', flat(name(q.ra)), q.a), row('÷', flat(name(q.rb)), q.b)], label: '계산한 비율(%)', v: q.v, want: show(q.v, q.z.n.dec || 1, q.z.n.raw), now: q.z.n.raw, name: flat(name(r))}]}); }
}
return {run, num, thick};
})();
if (typeof module !== 'undefined') module.exports = Calc;
