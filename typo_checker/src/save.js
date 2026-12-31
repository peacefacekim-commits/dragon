// 수정본 만들기. 원본에서 고친 글자만 바꾸고 나머지 내용·서식은 그대로 둔다.
const Saver = (() => {
'use strict';
const join = list => { const out = new Uint8Array(list.reduce((n, b) => n + b.length, 0)); let p = 0; for (const b of list){ out.set(b, p); p += b.length; } return out; };
const pipe = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());

/* ── HWP(CFB 묶음): 항목 구조는 원본 그대로 두고 내용만 바꿔 다시 쓴다 ── */
const FREE = 0xFFFFFFFF, END = 0xFFFFFFFE;
function readCfb(u){
  const v = new DataView(u.buffer, u.byteOffset, u.length), size = 1 << v.getUint16(30, true), per = size / 4;
  const sec = n => u.subarray((n + 1) * size, (n + 2) * size), u32 = (b, i) => new DataView(b.buffer, b.byteOffset).getUint32(i * 4, true);
  const fatAt = []; for (let i = 0; i < 109; i++){ const s = v.getUint32(76 + i * 4, true); if (s < END) fatAt.push(s); }
  for (let s = v.getUint32(68, true), n = v.getUint32(72, true); n-- && s < END;){ const b = sec(s); for (let i = 0; i < per - 1; i++) if (u32(b, i) < END) fatAt.push(u32(b, i)); s = u32(b, per - 1); }
  const fat = fatAt.flatMap(s => { const b = sec(s); return Array.from({length: per}, (_, i) => u32(b, i)); });
  const chain = s => { const out = []; for (; s < END && out.length <= fat.length; s = fat[s]) out.push(sec(s)); return join(out); };
  const dir = chain(v.getUint32(48, true)).slice(), dv = new DataView(dir.buffer), list = [];
  const mini = chain(v.getUint32(60, true)), root = chain(dv.getUint32(116, true));
  for (let i = 0; i * 128 < dir.length; i++){
    const at = i * 128, type = dir[at + 66], e = {at, type, name: new TextDecoder('utf-16le').decode(dir.subarray(at, at + Math.max(0, dv.getUint16(at + 64, true) - 2))), left: dv.getUint32(at + 68, true), right: dv.getUint32(at + 72, true), child: dv.getUint32(at + 76, true)};
    if (type === 2){ const n = dv.getUint32(at + 120, true), s = dv.getUint32(at + 116, true);
      if (n >= 4096) e.data = chain(s).slice(0, n); else { const out = []; for (let k = s; k < END && out.length <= 64; k = u32(mini, k)) out.push(root.subarray(k * 64, k * 64 + 64)); e.data = join(out).slice(0, n); } }
    list.push(e);
  }
  (function walk(i, path){ const e = list[i]; if (!e || e.path) return; e.path = path + e.name; walk(e.left, path); walk(e.right, path); if (e.type === 1) walk(e.child, e.path + '/'); })(list[0].child, '');
  return {dir, list};
}
function writeCfb({dir, list}){
  const S = 512, body = [], fat = [], d = dir.slice(), dv = new DataView(d.buffer);
  const put = b => { if (!b.length) return END; const n = Math.ceil(b.length / S), at = fat.length, p = new Uint8Array(n * S); p.set(b); body.push(p); for (let i = 0; i < n; i++) fat.push(i < n - 1 ? at + i + 1 : END); return at; };
  const small = [], mini = [];
  for (const e of list) if (e.type === 2){ let at = END; const b = e.data;
    if (b.length >= 4096) at = put(b); else if (b.length){ const n = Math.ceil(b.length / 64), p = new Uint8Array(n * 64); p.set(b); at = mini.length; small.push(p); for (let i = 0; i < n; i++) mini.push(i < n - 1 ? at + i + 1 : END); }
    dv.setUint32(e.at + 116, at, true); dv.setUint32(e.at + 120, b.length, true); dv.setUint32(e.at + 124, 0, true); }
  const root = join(small); dv.setUint32(116, put(root), true); dv.setUint32(120, root.length, true); dv.setUint32(124, 0, true);
  while (mini.length % 128) mini.push(FREE);
  const bytes = a => { const b = new Uint8Array(a.length * 4), w = new DataView(b.buffer); a.forEach((x, i) => w.setUint32(i * 4, x, true)); return b; };
  const miniAt = put(bytes(mini)), dirAt = put(d);
  let nf = 0, nd = 0; for (;;){ const f = Math.ceil((fat.length + nf + nd) / 128), x = Math.max(0, Math.ceil((f - 109) / 127)); if (f === nf && x === nd) break; nf = f; nd = x; }
  const fatAt = Array.from({length: nf}, (_, i) => fat.length + i), difAt = fat.length + nf;
  for (let i = 0; i < nf; i++) fat.push(0xFFFFFFFD); for (let i = 0; i < nd; i++) fat.push(0xFFFFFFFC); while (fat.length % 128) fat.push(FREE);
  const dif = []; for (let i = 0; i < nd; i++) dif.push(...Array.from({length: 127}, (_, k) => fatAt[109 + i * 127 + k] ?? FREE), i < nd - 1 ? difAt + i + 1 : END);
  const h = new Uint8Array(S), w = new DataView(h.buffer); h.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
  w.setUint16(24, 0x3E, true); w.setUint16(26, 3, true); w.setUint16(28, 0xFFFE, true); w.setUint16(30, 9, true); w.setUint16(32, 6, true);
  w.setUint32(44, nf, true); w.setUint32(48, dirAt, true); w.setUint32(56, 4096, true); w.setUint32(60, miniAt, true); w.setUint32(64, mini.length / 128, true); w.setUint32(68, nd ? difAt : END, true); w.setUint32(72, nd, true);
  for (let i = 0; i < 109; i++) w.setUint32(76 + i * 4, fatAt[i] ?? FREE, true);
  return join([h, ...body, bytes(fat), bytes(dif)]);
}
const bodyOf = (list, e) => list.find(x => x.path === 'FileHeader').data[36] & 1 ? inflate(e.data) : e.data;
function records(b){ // 본문 기록 → [{tag, level, data}]
  const v = new DataView(b.buffer, b.byteOffset, b.length), out = [];
  for (let p = 0; p + 4 <= b.length;){ const h = v.getUint32(p, true); let n = h >>> 20; p += 4; if (n === 4095){ n = v.getUint32(p, true); p += 4; } out.push({tag: h & 1023, level: h >>> 10 & 1023, data: b.subarray(p, p + n)}); p += n; }
  return out;
}
function unrecords(list){ return join(list.flatMap(r => { const n = r.data.length, h = new Uint8Array(n < 4095 ? 4 : 8), w = new DataView(h.buffer); w.setUint32(0, (r.tag | r.level << 10 | Math.min(n, 4095) << 20) >>> 0, true); if (n >= 4095) w.setUint32(4, n, true); return [h, r.data]; })); }
const units = d => Array.from({length: d.length >> 1}, (_, i) => d[i * 2] | d[i * 2 + 1] << 8), LONG = /^([1-9]|1[1246789]|15|2[0-3])$/;
function glyphs(d){ const u = units(d), out = []; for (let i = 0; i < u.length;){ const c = u[i]; if (c < 32 && LONG.test(c)){ if (c === 9) out.push([' ', -1]); i += 8; } else { if (c >= 32) out.push([String.fromCharCode(c), i]); else if (c !== 13) out.push([c === 24 ? '-' : ' ', -1]); i++; } } return out; } // [글자, 자리]. 자리 -1은 고칠 수 없는 기호
function shaper(file){ // 글자·문단 모양을 복사해 조금 바꾼 새 모양을 문서 정보 끝에 더한다. 원래 모양은 그대로 둔다
  const info = file.list.find(x => x.path === 'DocInfo'), rs = records(bodyOf(file.list, info)), memo = new Map(); let dirty = false;
  const add = (tag, slot, id, how, fix) => { const k = tag + '|' + id + '|' + how; if (memo.has(k)) return memo.get(k); const at = rs.flatMap((r, i) => r.tag === tag ? [i] : []); if (!rs[at[id]]) throw Error('글자 모양을 찾지 못했습니다.');
    const d = rs[at[id]].data.slice(); fix(d, new DataView(d.buffer)); rs.splice(at[at.length - 1] + 1, 0, {...rs[at[id]], data: d}); const m = rs.findIndex(r => r.tag === 17), c = rs[m].data.slice(), w = new DataView(c.buffer); w.setInt32(slot * 4, w.getInt32(slot * 4, true) + 1, true); rs[m] = {...rs[m], data: c}; dirty = true; memo.set(k, at.length); return at.length; };
  return {
    char: (id, by) => add(21, 9, id, by, (d, v) => { for (let i = 21; i < 28; i++) v.setInt8(i, Math.max(-50, v.getInt8(i) + by)); }),
    para: (id, e) => add(25, 13, id, e.line + '/' + e.keep + '/' + e.brk + '/' + e.sb, (d, v) => { if (e.sb) v.setInt32(16, 0, true); if (e.brk) v.setUint32(0, (v.getUint32(0, true) | 1 << 19) >>> 0, true); if (e.keep) v.setUint32(0, (v.getUint32(0, true) | 1 << 17) >>> 0, true); if (e.line){ if (v.getUint32(0, true) & 3) throw Error('줄 간격 방식이 다릅니다.'); v.setInt32(24, v.getInt32(24, true) + e.line, true); if (d.length >= 54) v.setInt32(50, v.getInt32(50, true) + e.line, true); } }),
    async done(pack){ if (dirty) info.data = await pack(unrecords(rs)); },
  };
}
function formatPara(rs, h, e, shape){
  const w0 = rs[h].data.slice(), w = new DataView(w0.buffer);
  if (e.spacing) for (let k = h + 1; k < rs.length && rs[k].tag >= 67 && rs[k].tag <= 70; k++) if (rs[k].tag === 68){ const d = rs[k].data.slice(), v = new DataView(d.buffer); for (let p = 4; p < d.length; p += 8) v.setUint32(p, shape.char(v.getUint32(p, true), e.spacing), true); rs[k] = {...rs[k], data: d}; }
  if (e.line || e.keep || e.brk || e.sb) w.setUint16(8, shape.para(w.getUint16(8, true), e), true);
  w.setUint16(16, 0, true); rs[h] = {...rs[h], data: w0}; for (let k = h + 1; k < rs.length && rs[k].tag >= 67 && rs[k].tag <= 70; k++) if (rs[k].tag === 69){ rs.splice(k, 1); break; }
}
function dropLines(rs){ // 쪽 나눔이 달라지므로 본문 문단의 줄 위치를 모두 지워 한글이 다시 잡게 한다
  for (let k = 0; k < rs.length; k++) if (rs[k].tag === 66 && rs[k].level === 0) for (let q = k + 1; q < rs.length && rs[q].tag >= 67 && rs[q].tag <= 70; q++) if (rs[q].tag === 69){ const d = rs[k].data.slice(); new DataView(d.buffer).setUint16(16, 0, true); rs[k] = {...rs[k], data: d}; rs.splice(q, 1); break; }
}
function cutAbove(rs, h, e){ // 표 칸 안: 이 문단 바로 위의 빈 문단 e.n개를 지운다
  const lv = rs[h].level, bad = () => Object.assign(Error('빈 줄이 아닙니다.'), {key: e.key}); let a = h, left = e.n;
  while (left--){ let q = a - 1; while (q >= 0 && rs[q].level > lv) q--; if (q < 0 || rs[q].tag !== 66 || rs[q].level !== lv || rs.slice(q + 1, a).some(r => r.tag > 70 || r.tag === 67 && glyphs(r.data).some(c => c[0].trim()))) throw bad(); a = q; }
  let c = a - 1; while (c >= 0 && !(rs[c].tag === 72 && rs[c].level === lv)) c--; if (c < 0) throw bad(); const d = rs[c].data.slice(), v = new DataView(d.buffer); v.setUint16(0, v.getUint16(0, true) - e.n, true); rs[c] = {...rs[c], data: d}; rs.splice(a, h - a);
}
function dropDeep(rs, h){ // 표 안의 높이가 달라지면 그 표의 줄 위치도 모두 다시 잡게 한다
  let a = h; while (rs[a].level > 0) a--; let z = a + 1; while (z < rs.length && rs[z].level > 0) z++;
  for (let k = z - 1; k > a; k--) if (rs[k].tag === 69){ let q = k; while (rs[q].tag !== 66) q--; const d = rs[q].data.slice(); new DataView(d.buffer).setUint16(16, 0, true); rs[q] = {...rs[q], data: d}; rs.splice(k, 1); }
}
function patchPara(rs, h, e){ // h: 문단 머리 기록의 번호
  const part = t => { for (let k = h + 1; k < rs.length && rs[k].tag >= 67 && rs[k].tag <= 70 && rs[k].level === rs[h].level + 1; k++) if (rs[k].tag === t) return k; return -1; };
  const ti = part(67), cs = glyphs(rs[ti].data), i = locate(cs.map(c => c[0]).join(''), e), cut = cs.slice(i, i + e.old.length);
  if (i < 0 || !cut.length || cut.some((c, k) => c[1] < 0 || c[1] !== cut[0][1] + k)) throw Object.assign(Error('고칠 글자를 찾지 못했습니다.'), {key: e.key});
  const at = cut[0][1], n = e.old.length, m = e.text.length, u = units(rs[ti].data); u.splice(at, n, ...Array.from(e.text, c => c).join('').split('').map(c => c.charCodeAt(0)));
  const td = new Uint8Array(u.length * 2); u.forEach((c, k) => { td[k * 2] = c & 255; td[k * 2 + 1] = c >> 8; }); rs[ti] = {...rs[ti], data: td};
  const move = p => p <= at ? p : p >= at + n ? p + m - n : at + m, head = rs[h].data.slice(), w = new DataView(head.buffer); w.setUint32(0, ((w.getUint32(0, true) & 0x80000000) | u.length) >>> 0, true);
  const table = (k, size, fix) => { const d = rs[k].data.slice(), v = new DataView(d.buffer), rows = []; for (let p = 0; p + size <= d.length; p += size){ fix(v, p); rows.push(d.subarray(p, p + size)); } return rows; }, pos = r => new DataView(r.buffer, r.byteOffset).getUint32(0, true);
  const c = part(68); if (c > 0){ const rows = table(c, 8, (v, p) => v.setUint32(p, move(v.getUint32(p, true)), true)).filter((r, k, l) => !l[k + 1] || pos(l[k + 1]) !== pos(r)); rs[c] = {...rs[c], data: join(rows)}; w.setUint16(12, rows.length, true); } // 글자 모양 자리
  const g = part(70); if (g > 0) rs[g] = {...rs[g], data: join(table(g, 12, (v, p) => { v.setUint32(p, move(v.getUint32(p, true)), true); v.setUint32(p + 4, move(v.getUint32(p + 4, true)), true); }))};
  w.setUint16(16, 0, true); rs[h] = {...rs[h], data: head};
  const l = part(69); if (l > 0) rs.splice(l, 1); // 줄 위치는 한글이 열 때 다시 잡는다
  if (u.length === 1) rs.splice(part(67), 1);
}
async function hwp(original, edits){ // 고친 문단의 기록만 바꾼다. edits는 hwpx()와 같다
  const file = readCfb(original), secs = new Map(), found = new Map();
  for (const e of edits){
    if (!secs.has(e.sec)){ const f = file.list.find(x => x.path === 'BodyText/Section' + e.sec); if (!f) throw Error('본문을 찾지 못했습니다.'); secs.set(e.sec, {f, rs: records(bodyOf(file.list, f))}); }
    if (found.has(e.key)) continue;
    const {rs} = secs.get(e.sec); let a = -1; for (let n = -1, k = 0; k < rs.length; k++) if (rs[k].tag === 66 && rs[k].level === 0 && ++n === e.para){ a = k; break; }
    const same = []; for (let k = a; a >= 0 && k < rs.length && (k === a || rs[k].level > 0); k++) if (rs[k].tag === 66){ const t = rs[k + 1]?.tag === 67 ? bare(glyphs(rs[k + 1].data).map(c => c[0]).join('')) : ''; if (t === bare(e.before)) same.push(rs[k]); if (e.top) break; }
    const p = same[same.length > 1 && !e.top ? e.order : 0]; if (!p) throw Object.assign(Error('고칠 문단을 찾지 못했습니다.'), {key: e.key}); p.mark = e.key; found.set(e.key, p);
  }
  const shape = shaper(file), flow = new Set();
  for (const e of edits){ const {rs} = secs.get(e.sec), h = rs.findIndex(r => r.mark === e.key); if (e.del && e.n){ flow.add(rs); cutAbove(rs, h, e); } else if (e.del){ flow.add(rs); let q = h + 1; while (q < rs.length && rs[q].level > 0) q++; if (q >= rs.length || h === 0 || rs.slice(h, q).some(r => r.tag > 70)) throw Object.assign(Error('빈 줄이 아닙니다.'), {key: e.key}); rs.splice(h, q - h); } else if (e.fmt){ formatPara(rs, h, e, shape); flow.add(rs); } else patchPara(rs, h, e); }
  for (const e of edits) if (e.fmt && e.path){ const {rs} = secs.get(e.sec); dropDeep(rs, rs.findIndex(r => r.mark === e.key)); }
  for (const rs of flow) dropLines(rs);
  const packed = file.list.find(x => x.path === 'FileHeader').data[36] & 1;
  const pack = async b => packed ? pipe(b, new CompressionStream('deflate-raw')) : b; await shape.done(pack);
  for (const {f, rs} of secs.values()) f.data = await pack(unrecords(rs));
  return writeCfb(file);
}

function inflate(u){ // 압축 풀기. 브라우저 기능은 뒤에 여분 바이트가 붙은 한글 파일을 거부해서 직접 푼다
  const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], LX = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577], DX = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  let p = 0, bit = 0, out = new Uint8Array(u.length * 5 + 1024), n = 0;
  const bits = k => { let v = 0; for (let i = 0; i < k; i++){ if (p >= u.length) throw Error('압축이 깨졌습니다.'); v |= (u[p] >> bit & 1) << i; if (++bit === 8){ bit = 0; p++; } } return v; };
  const room = k => { if (n + k > out.length){ const b = new Uint8Array(Math.max(out.length * 2, n + k)); b.set(out); out = b; } };
  const tree = ls => { const c = new Uint16Array(16), at = new Uint16Array(17), sym = []; for (const l of ls) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) at[i + 1] = at[i] + c[i]; ls.forEach((l, i) => { if (l) sym[at[l]++] = i; }); return {c, sym}; };
  const read = t => { let code = 0, first = 0, i = 0; for (let l = 1; l < 16; l++){ code |= bits(1); const k = t.c[l]; if (code - k < first) return t.sym[i + code - first]; i += k; first = first + k << 1; code <<= 1; } throw Error('압축이 깨졌습니다.'); };
  for (let last = 0; !last;){ last = bits(1); const type = bits(2); let L, D;
    if (type === 0){ if (bit){ bit = 0; p++; } const k = u[p] | u[p + 1] << 8; p += 4; room(k); out.set(u.subarray(p, p + k), n); n += k; p += k; continue; }
    if (type === 1){ L = tree(Array.from({length: 288}, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); D = tree(Array(30).fill(5)); }
    else if (type === 2){ const a = bits(5) + 257, b = bits(5) + 1, k = bits(4) + 4, o = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15], cl = Array(19).fill(0); for (let i = 0; i < k; i++) cl[o[i]] = bits(3);
      const t = tree(cl), ls = []; while (ls.length < a + b){ const x = read(t); if (x < 16) ls.push(x); else { const v = x === 16 ? ls[ls.length - 1] : 0; for (let r = x === 16 ? 3 + bits(2) : x === 17 ? 3 + bits(3) : 11 + bits(7); r--;) ls.push(v); } } L = tree(ls.slice(0, a)); D = tree(ls.slice(a, a + b)); }
    else throw Error('압축이 깨졌습니다.');
    for (;;){ const x = read(L); if (x === 256) break; if (x < 256){ room(1); out[n++] = x; continue; } const k = LB[x - 257] + bits(LX[x - 257]), y = read(D), d = DB[y] + bits(DX[y]); room(k); for (let i = 0; i < k; i++, n++) out[n] = out[n - d]; } }
  return out.subarray(0, n);
}
function hwpTexts(u){ // 본문(머리말·각주·글상자 포함)의 글 기록을 모두 센다
  const {list} = readCfb(u), count = new Map();
  for (const e of list) if (e.type === 2 && e.path.startsWith('BodyText/')) for (const r of records(bodyOf(list, e))) if (r.tag === 67){ let k = ''; for (const c of units(r.data)) k += String.fromCharCode(c); count.set(k, (count.get(k) || 0) + 1); }
  return count;
}
function changed(a, b){ // 달라진 글 기록 수
  const x = hwpTexts(a), y = hwpTexts(b); let gone = 0, born = 0;
  for (const [k, n] of x) gone += Math.max(0, n - (y.get(k) || 0)); for (const [k, n] of y) born += Math.max(0, n - (x.get(k) || 0)); return Math.max(gone, born);
}

/* ── HWPX(ZIP 묶음): 해당 문단의 글자만 바꾼다 ── */
const crcTable = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = crcTable[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function readZip(u){
  const v = new DataView(u.buffer, u.byteOffset, u.length); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('HWPX 구조를 읽지 못했습니다.');
  const out = []; for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;){
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), at = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
    out.push({name: new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), central: u.slice(p, p + 46 + nl), raw: u.subarray(at, at + v.getUint32(p + 20, true))}); p += 46 + nl + xl + cl; }
  return out;
}
const method = f => new DataView(f.central.buffer).getUint16(10, true);
const unzip = async f => method(f) ? pipe(f.raw, new DecompressionStream('deflate-raw')) : f.raw;
async function rezip(f, bytes){ const w = new DataView(f.central.buffer); f.raw = await pipe(bytes, new CompressionStream('deflate-raw')); w.setUint16(10, 8, true); w.setUint32(16, crc32(bytes), true); w.setUint32(20, f.raw.length, true); w.setUint32(24, bytes.length, true); }
function writeZip(list){
  const out = [], dir = []; let pos = 0;
  for (const f of list){ const c = f.central, w = new DataView(c.buffer), name = c.subarray(46), h = new Uint8Array(30), x = new DataView(h.buffer);
    w.setUint16(8, w.getUint16(8, true) & ~8, true); w.setUint16(30, 0, true); w.setUint16(32, 0, true); w.setUint32(42, pos, true);
    x.setUint32(0, 0x04034b50, true); h.set(c.subarray(6, 28), 4); x.setUint16(26, name.length, true); out.push(h, name, f.raw); dir.push(c); pos += 30 + name.length + f.raw.length; }
  const e = new Uint8Array(22), w = new DataView(e.buffer); w.setUint32(0, 0x06054b50, true); w.setUint16(8, list.length, true); w.setUint16(10, list.length, true); w.setUint32(12, dir.reduce((n, c) => n + c.length, 0), true); w.setUint32(16, pos, true);
  return join([...out, ...dir, e]);
}
const kids = (e, n) => [...e.children].filter(c => c.localName === n), bare = s => s.replace(/\s/g, '');
function chars(p){ // 문단 자신의 글자 → [글자, 글자 마디, 위치]
  const out = []; const walk = n => { for (const c of n.childNodes) if (c.nodeType === 3) for (let i = 0; i < c.data.length; i++) out.push([c.data[i], c, i]); else if (c.nodeType === 1) /^(tab|lineBreak|nbSpace|fwSpace)$/.test(c.localName) ? out.push([' ', null, 0]) : walk(c); };
  for (const r of kids(p, 'run')) for (const t of kids(r, 't')) walk(t); return out; }
const nth = (text, w, at) => { let n = 0; for (let i = text.indexOf(w); i >= 0 && i < at; i = text.indexOf(w, i + 1)) n++; return n; };
function locate(text, e){ let i = -1; for (let n = nth(e.before, e.old, e.o); n >= 0; n--){ i = text.indexOf(e.old, i + 1); if (i < 0) break; } return i; }
async function hwpx(original, edits){ // edits: [{sec, para, order, before, o, old, text}] 고친 순서대로
  const zip = readZip(original), docs = new Map(), found = new Map(), flow = new Set(), memo = new Map(); let head = null;
  const parse = async (name, what) => { const f = zip.find(f => f.name === name); if (!f) throw Error(what + '을 찾지 못했습니다.'); const s = new TextDecoder().decode(await unzip(f)), dom = new DOMParser().parseFromString(s, 'application/xml'); if (dom.getElementsByTagName('parsererror').length) throw Error(what + '을 읽지 못했습니다.'); return {f, dom, decl: (s.match(/^\uFEFF?<\?xml[^>]*\?>/) || [''])[0]}; };
  const all = (n, name) => [...n.getElementsByTagName('*')].filter(x => x.localName === name);
  const shape = (name, id, how, fix) => { const k = name + '|' + id + '|' + how; if (memo.has(k)) return memo.get(k); const list = all(head.dom, name), from = list.find(x => x.getAttribute('id') === id); if (!from) throw Error('글자 모양을 찾지 못했습니다.');
    const c = from.cloneNode(true), n = String(Math.max(...list.map(x => +x.getAttribute('id'))) + 1), box = from.parentNode; c.setAttribute('id', n); fix(c); box.append(c); if (box.hasAttribute('itemCnt')) box.setAttribute('itemCnt', +box.getAttribute('itemCnt') + 1); memo.set(k, n); return n; };
  for (const e of edits){
    if (!docs.has(e.sec)){ const f = zip.find(f => f.name === `Contents/section${e.sec}.xml`); if (!f) throw Error('본문을 찾지 못했습니다.');
      const s = new TextDecoder().decode(await unzip(f)), dom = new DOMParser().parseFromString(s, 'application/xml'); if (dom.getElementsByTagName('parsererror').length) throw Error('본문을 읽지 못했습니다.');
      docs.set(e.sec, {f, dom, decl: (s.match(/^\uFEFF?<\?xml[^>]*\?>/) || [''])[0]}); }
    if (!found.has(e.key)){ const top = kids(docs.get(e.sec).dom.documentElement, 'p')[e.para], same = !top ? [] : [top, ...[...top.getElementsByTagName('*')].filter(x => x.localName === 'p')].filter(x => bare(chars(x).map(c => c[0]).join('')) === bare(e.before));
      const p = same[same.length > 1 && !e.top ? e.order : 0]; if (!p) throw Object.assign(Error('고칠 문단을 찾지 못했습니다.'), {key: e.key}); found.set(e.key, p); }
  }
  if (edits.some(e => e.fmt)) head = await parse('Contents/header.xml', '서식 정보');
  for (const e of edits){ // 자리를 모두 정한 뒤에 고친다. 같은 글이 든 칸의 순서가 밀리지 않게
    if (e.fmt){ const p = found.get(e.key); flow.add(docs.get(e.sec));
      if (e.path){ let t = p; while (t.parentNode !== docs.get(e.sec).dom.documentElement) t = t.parentNode; for (const l of all(t, 'linesegarray')) l.remove(); }
      if (e.del && e.n){ for (let k = 0; k < e.n; k++){ const q = p.previousElementSibling; if (!q || q.localName !== 'p' || bare(chars(q).map(c => c[0]).join('')) || kids(q, 'run').some(r => [...r.children].some(c => c.localName !== 't'))) throw Object.assign(Error('빈 줄이 아닙니다.'), {key: e.key}); q.remove(); } continue; }
      if (e.del){ if (kids(p, 'run').some(r => [...r.children].some(c => c.localName !== 't'))) throw Object.assign(Error('빈 줄이 아닙니다.'), {key: e.key}); p.remove(); continue; }
      if (e.spacing) for (const r of kids(p, 'run')) r.setAttribute('charPrIDRef', shape('charPr', r.getAttribute('charPrIDRef'), e.spacing, c => { for (const x of kids(c, 'spacing')) for (const a of [...x.attributes]) if (/^-?\d+$/.test(a.value)) x.setAttribute(a.name, Math.max(-50, +a.value + e.spacing)); }));
      if (e.line || e.keep || e.brk || e.sb) p.setAttribute('paraPrIDRef', shape('paraPr', p.getAttribute('paraPrIDRef'), e.line + '/' + e.keep + '/' + e.brk + '/' + e.sb, c => { if (e.sb) for (const m of all(c, 'margin')) for (const x of kids(m, 'prev')) x.setAttribute('value', '0'); if (e.line) for (const x of all(c, 'lineSpacing')){ if (x.getAttribute('type') !== 'PERCENT') throw Error('줄 간격 방식이 다릅니다.'); x.setAttribute('value', +x.getAttribute('value') + e.line); } if (e.keep) for (const x of all(c, 'breakSetting')) x.setAttribute('keepWithNext', '1'); if (e.brk) for (const x of all(c, 'breakSetting')) x.setAttribute('pageBreakBefore', '1'); }));
      for (const l of kids(p, 'linesegarray')) l.remove(); continue; }
    const p = found.get(e.key), cs = chars(p), text = cs.map(c => c[0]).join(''), i = locate(text, e);
    const cut = i < 0 ? [] : cs.slice(i, i + e.old.length); if (!cut.length || cut.some(c => !c[1])) throw Object.assign(Error('고칠 글자를 찾지 못했습니다.'), {key: e.key});
    for (let k = cut.length - 1; k >= 0; k--){ const [, n, at] = cut[k]; n.data = n.data.slice(0, at) + (k ? '' : e.text) + n.data.slice(at + 1); }
    for (const l of kids(p, 'linesegarray')) l.remove(); // 줄 위치는 한글이 열 때 다시 잡는다
  }
  for (const {dom} of flow) for (const p of kids(dom.documentElement, 'p')) for (const l of kids(p, 'linesegarray')) l.remove();
  for (const {f, dom, decl} of [...docs.values(), ...(head ? [head] : [])]) await rezip(f, new TextEncoder().encode(decl + new XMLSerializer().serializeToString(dom.documentElement)));
  return writeZip(zip);
}
async function breaks(u){ // 구역·문단마다 쪽 나눔이 걸려 있는지
  const out = []; if (u[0] === 0xD0){ const {list} = readCfb(u); for (const e of list){ const m = /^BodyText\/Section(\d+)$/.exec(e.path || ''); if (m) out[m[1]] = records(bodyOf(list, e)).filter(r => r.tag === 66 && r.level === 0).map(r => !!(r.data[11] & 5)); } return out; }
  for (const f of readZip(u)){ const m = /^Contents\/section(\d+)\.xml$/.exec(f.name); if (m) out[m[1]] = kids(new DOMParser().parseFromString(new TextDecoder().decode(await unzip(f)), 'application/xml').documentElement, 'p').map(p => p.getAttribute('pageBreak') === '1'); } return out;
}
return {hwp, hwpx, breaks, changed, inflate, readCfb, writeCfb, raw: {records, unrecords, bodyOf, units, readCfb, writeCfb, readZip, unzip, rezip, writeZip, pipe}};
})();
if (typeof module !== 'undefined') module.exports = Saver;
