// 화면 + 검사 규칙 + 문서 엔진(@rhwp/core) + 사전(hunspell-wasm, dictionary-ko) → 한글오기검사.html 한 파일로 합친다.
// 사용: npm pack @rhwp/core@0.9.3 hunspell-wasm@0.3.0 dictionary-ko@2.0.0 후 압축을 풀고
//       node build.mjs <rhwp package> <hunspell-wasm package> <dictionary-ko package>
import fs from 'node:fs';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
const [rhwp, hun, dic] = process.argv.slice(2);
const here = p => fileURLToPath(new URL(p, import.meta.url)), text = f => fs.readFileSync(f, 'utf8');
const inline = js => js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const r = inline(text(rhwp + '/rhwp.js')
  .replace(/^export \{ initSync, __wbg_init as default \};$/m, 'return {init: __wbg_init, HwpDocument};')
  .replace(/^export (class|function) /gm, '$1 ').replace("new URL('rhwp_bg.wasm', import.meta.url)", 'undefined'));
const h = inline(text(hun + '/wasm/hunspell.js').replace(/export default Hunspell;/, 'return Hunspell;').replace(/import\.meta\.url/g, '"file:///"').replace(/await import\("module"\)/, '{}'));
if (/^export |^import |import\.meta/m.test(r + h)) throw Error('라이브러리 형식이 바뀌었습니다. 변환 규칙을 확인하세요.');
const data = (id, f) => `<script type="text/plain" id="${id}">${zlib.gzipSync(fs.readFileSync(f), {level: 9}).toString('base64')}</script>`;
const lic = [rhwp + '/LICENSE', rhwp + '/notices/THIRD_PARTY_LICENSES.md', hun + '/COPYING.MPL', dic + '/license'].map(text).join('\n\n----\n\n').replace(/</g, '&lt;');
const add = [`<script type="text/plain" id="licenses">${lic}</script>`, `<script>const RHWP = (() => {\n${r}\n})();</script>`, `<script>const HunspellModule = (() => {\n${h}\n})();</script>`,
  data('rhwpWasm', rhwp + '/rhwp_bg.wasm'), data('hunWasm', hun + '/wasm/hunspell.wasm'), data('koAff', dic + '/index.aff'), data('koDic', dic + '/index.dic'), `<script>globalThis.CheckerTerms = ${JSON.stringify({main: text(here('medical.txt')), more: text(here('medical_more.txt')), bohun: text(here('bohun.txt')) + '\n' + text(here('work.txt')), law: text(here('law_words.txt')) + '\n' + text(here('work_pass.txt')), names: text(here('law_names.txt'))})};</script>`, `<script>${inline(text(here('check.js')))}</script>`, `<script>${inline(text(here('calc.js')))}</script>`, `<script>${inline(text(here('save.js')))}</script>`, `<script>${inline(text(here('form.js')))}</script>`, `<script>${inline(text(here('blank.js')))}</script>`, `<script>${inline(text(here('merge.js')))}</script>`].join('\n');
fs.writeFileSync(here('../한글오기검사.html'), text(here('index.src.html')).replace('<!--LIB-->', () => add));
