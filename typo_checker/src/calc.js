// 표 계산 확인: 합계·소계 칸이 항목을 더한 값과 맞는지, 비율 칸이 다른 줄과 맞는지 본다.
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
function run(cells, unit = ''){ // unit: 표 둘레의 단위 표시. cells: [{r, c, rs, cs, text}] → [{cell, now, want, why}]
  const R = Math.max(...cells.map(x => x.r + x.rs)), C = Math.max(...cells.map(x => x.c + x.cs)); if (R < 2 || C < 2 || R * C > 4000) return [];
  const g = Array.from({length: R}, () => Array(C).fill(null)); for (const x of cells){ x.n = num(x.text); for (let r = x.r; r < x.r + x.rs; r++) for (let c = x.c; c < x.c + x.cs; c++) if (g[r]) g[r][c] = x; }
  const T = Array.from({length: C}, (_, c) => g.map(row => row[c])), out = new Map(); out.round = BIG.test(unit + cells.map(x => x.text.length < 40 ? x.text : '').join(' ')); // 큰 단위로 반올림한 표
  // 머리 줄 수: 숫자가 절반 이상(또는 min개 이상)인 첫 줄 앞까지. 2026 같은 연도는 제목으로 본다
  const val = x => real(x) && !/^(19|20)\d\d$/.test(flat(x.text)), lead = (m, min) => { for (let i = 0; i < m.length; i++){ const a = [...new Set(m[i])].slice(1).filter(x => x && x.text.trim()); if (a.length && a.some(val) && (a.filter(x => x.n).length * 2 >= a.length || a.filter(val).length >= min)) return i; } return 0; };
  const top = lead(g, 2); let left = lead(T.map(col => [null, ...col.slice(top)])); if (!top && !left) return [];
  { const k = T[left]?.slice(top).map(x => x?.n?.v).filter(v => v !== undefined); if (left < C - 1 && k?.length > 1 && k.slice(0, -1).every((v, i) => v === i + 1)){ const rest = lead(T.slice(left + 1).map(col => [null, ...col.slice(top)])); left += 1 + rest; } } // 연번
  sums(g, T, top, left, out); sums(T, g, left, top, out); rates(g, top, left, out); rates(T, left, top, out);
  return [...out.values()];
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
        const dec = Math.max(x.n.dec, ...own.map(y => y.n.dec)), sum = own.reduce((s, y, i) => s + y.n.v * parts[i].s, 0), tol = dec ? own.length * .5 * 10 ** -Math.min(x.n.dec, ...own.filter(real).map(y => y.n.dec)) : 0; res.push({x, sum, dec, own, parts, ok: Math.abs(sum - x.n.v) <= tol + 1e-7}); }
      const good = res.filter(y => y.ok).length; if (!best || good > best.good) best = {res, good, parts}; }
    const bad = best.res.filter(y => !y.ok && !(out.round && Math.abs(y.sum - y.x.n.v) <= Math.max(1, y.own.length / 2) * 10 ** -y.x.n.dec)); if (!bad.length || best.good < bad.length && !formula && bad.some(y => nested(y.own) || y.own.length > 11 && y.sum > y.x.n.v * 1.5)) continue; const line = y => y.own.map((o, i) => (i ? y.parts[i].s < 0 ? ' - ' : ' + ' : '') + show(o.n.v, o.n.dec, o.n.raw)).join('');
    const names = flat(noParen(head.text)) || '합계', put = (y, want, why) => { if (!out.has(y.x)) out.set(y.x, {cell: y.x, now: y.x.n.raw, want, why}); };
    if (best.good >= bad.length || best.good + best.res.length - bad.length > bad.length || formula) for (const y of bad){ const gap = Math.abs(y.sum - y.x.n.v); put(y, show(y.sum, y.x.n.dec, y.x.n.raw), `${names} ${show(y.x.n.v, y.x.n.dec, y.x.n.raw)}인데 항목을 더하면 ${show(y.sum, y.dec, y.x.n.raw)}입니다. (${line(y)}) ${gap <= y.own.length / 2 && Math.abs(y.x.n.v) >= 1000 ? '반올림해서 생긴 차이인지 확인하세요.' : '합계가 틀렸는지 항목이 틀렸는지 확인하세요.'}`); }
    else if (plain){ if (!mark(done, cols, head)) continue; const y = bad[0]; put(y, '', `${names} ${show(y.x.n.v, y.x.n.dec, y.x.n.raw)}인데 항목을 더하면 ${show(y.sum, y.dec, y.x.n.raw)}입니다. (${line(y)})${bad.length > 1 ? ` 이 표는 ${names}가 맞지 않는 곳이 많습니다(다른 곳: ${bad.slice(1, 6).map(z => `${show(z.x.n.v, z.x.n.dec, z.x.n.raw)}←${show(z.sum, z.dec, z.x.n.raw)}`).join(', ')}${bad.length > 6 ? ' 등' : ''}). 표에 없는 항목이 있거나 겹쳐 센 것인지 확인하세요.` : ' 확인하세요.'}`); }
  }
}
const mark = (done, cols, head) => { for (const q of cols) if (q.p.includes(head)) done.add(q.c); return true; }; // 같은 합계 제목 아래는 한 번만 알린다
function rates(m, top, left, out){ // m의 줄 제목(왼쪽)이 비율이면 어느 두 줄을 나눈 값인지 찾아 나머지를 확인한다
  if (!left) return; const name = r => Array.from({length: left}, (_, c) => m[r][c]?.text || '').join(' '), rows = []; for (let r = top; r < m.length; r++) rows.push(r);
  for (const r of rows){ if (!isRate(name(r))) continue; const cs = []; for (let c = left; c < m[0].length; c++) if (real(m[r][c]) && !cs.some(q => m[r][q] === m[r][c])) cs.push(c); if (cs.length < 3) continue; let best = null;
    for (const a of rows) for (const b of rows){ if (a === b || a === r || b === r || isRate(name(a)) || isRate(name(b))) continue; const res = []; for (const c of cs){ const x = m[a][c]?.n, y = m[b][c]?.n, z = m[r][c]; if (!x || !y || !y.v) continue; const v = x.v / y.v * 100, step = 10 ** -z.n.dec; res.push({z, v, a: m[a][c], b: m[b][c], ok: Math.abs(v - z.n.v) < step + 1e-9}); }
      const good = res.filter(q => q.ok && q.z.n.v !== 0 && q.z.n.v !== 100).length; if (!best || good > best.good) best = {good, res}; }
    if (!best || best.good < 2 || best.good < best.res.length * .6) continue;
    for (const q of best.res) if (!q.ok && !out.has(q.z)) out.set(q.z, {cell: q.z, now: q.z.n.raw, want: show(q.v, q.z.n.dec || 1, q.z.n.raw), why: `${flat(name(r))} ${q.z.n.raw}인데 계산하면 ${show(q.v, Math.max(1, q.z.n.dec))}%입니다. (${show(q.a.n.v, q.a.n.dec, q.a.n.raw)} ÷ ${show(q.b.n.v, q.b.n.dec, q.b.n.raw)})`}); }
}
return {run, num};
})();
if (typeof module !== 'undefined') module.exports = Calc;
