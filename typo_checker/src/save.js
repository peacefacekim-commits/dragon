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
function hwp(original, edited){ // edited: 고친 뒤 엔진이 내보낸 HWP
  const a = readCfb(original), b = new Map(readCfb(edited).list.filter(e => e.type === 2).map(e => [e.path, e.data]));
  for (const e of a.list) if (e.type === 2 && /^(DocInfo$|PrvText$|BodyText\/)/.test(e.path)){ if (!b.has(e.path)) throw Error('본문 ' + e.path + '이(가) 없습니다.'); e.data = b.get(e.path); }
  return writeCfb(a);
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
async function hwpx(original, edits){ // edits: [{sec, para, order, before, o, old, text}] 고친 순서대로
  const zip = readZip(original), docs = new Map(), found = new Map();
  for (const e of edits){
    if (!docs.has(e.sec)){ const f = zip.find(f => f.name === `Contents/section${e.sec}.xml`); if (!f) throw Error('본문을 찾지 못했습니다.');
      const s = new TextDecoder().decode(await unzip(f)), dom = new DOMParser().parseFromString(s, 'application/xml'); if (dom.getElementsByTagName('parsererror').length) throw Error('본문을 읽지 못했습니다.');
      docs.set(e.sec, {f, dom, decl: (s.match(/^\uFEFF?<\?xml[^>]*\?>/) || [''])[0]}); }
    if (!found.has(e.key)){ const top = kids(docs.get(e.sec).dom.documentElement, 'p')[e.para], same = !top ? [] : [top, ...[...top.getElementsByTagName('*')].filter(x => x.localName === 'p')].filter(x => bare(chars(x).map(c => c[0]).join('')) === bare(e.before));
      const p = same[same.length > 1 ? e.order : 0]; if (!p) throw Error('고칠 문단을 찾지 못했습니다.'); found.set(e.key, p); }
  }
  for (const e of edits){ // 자리를 모두 정한 뒤에 고친다. 같은 글이 든 칸의 순서가 밀리지 않게
    const p = found.get(e.key), cs = chars(p), text = cs.map(c => c[0]).join(''); let i = -1; for (let n = nth(e.before, e.old, e.o); n >= 0; n--){ i = text.indexOf(e.old, i + 1); if (i < 0) break; }
    const cut = i < 0 ? [] : cs.slice(i, i + e.old.length); if (!cut.length || cut.some(c => !c[1])) throw Error('고칠 글자를 찾지 못했습니다.');
    for (let k = cut.length - 1; k >= 0; k--){ const [, n, at] = cut[k]; n.data = n.data.slice(0, at) + (k ? '' : e.text) + n.data.slice(at + 1); }
    for (const l of kids(p, 'linesegarray')) l.remove(); // 줄 위치는 한글이 열 때 다시 잡는다
  }
  for (const {f, dom, decl} of docs.values()) await rezip(f, new TextEncoder().encode(decl + new XMLSerializer().serializeToString(dom.documentElement)));
  return writeZip(zip);
}
return {hwp, hwpx, readCfb, writeCfb};
})();
if (typeof module !== 'undefined') module.exports = Saver;
