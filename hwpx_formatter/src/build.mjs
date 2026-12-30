// 화면(index.src.html) + HWP 변환 엔진(@rhwp/core) → 한글서식통일.html 한 파일로 합친다.
// 사용: npm pack @rhwp/core@0.9.3 후 압축을 풀고  node build.mjs <package 폴더>
import fs from 'node:fs';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
const pkg = process.argv[2];
const here = p => fileURLToPath(new URL(p, import.meta.url));
const js = fs.readFileSync(pkg + '/rhwp.js', 'utf8')
  .replace(/^export \{ initSync, __wbg_init as default \};$/m, 'return {init: __wbg_init, HwpDocument};')
  .replace(/^export (class|function) /gm, '$1 ')
  .replace("new URL('rhwp_bg.wasm', import.meta.url)", 'undefined')
  .replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
if (/^export |^import |import\.meta/m.test(js)) throw Error('rhwp.js 형식이 바뀌었습니다. 변환 규칙을 확인하세요.');
const wasm = zlib.gzipSync(fs.readFileSync(pkg + '/rhwp_bg.wasm'), {level: 9}).toString('base64');
const lic = [pkg + '/LICENSE', pkg + '/notices/THIRD_PARTY_LICENSES.md'].map(f => fs.readFileSync(f, 'utf8')).join('\n\n').replace(/</g, '&lt;');
const add = `<script type="text/plain" id="rhwpLicense">${lic}</script>\n<script>const RHWP = (() => {\n${js}\n})();</script>\n<script type="text/plain" id="rhwpWasm">${wasm}</script>`;
fs.writeFileSync(here('../한글서식통일.html'), fs.readFileSync(here('index.src.html'), 'utf8').replace('<!--RHWP-->', () => add));
