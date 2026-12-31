// 오기 검사 규칙. spell(word) → 사전에 있으면 true. 화면과 무관하게 동작한다.
const Checker = (() => {
'use strict';
const jong = c => { const n = c.charCodeAt(0) - 0xAC00; return n < 0 || n > 11171 ? -1 : n % 28; };

/* ── 1. 확실한 오기: [찾을 꼴, 바른 꼴, 설명] ── */
const TYPO = [
  [/됬/g, '됐', '‘되었’의 준말은 ‘됐’입니다.'],
  [/되(?=(요|서|야)(?![가-힣]))/g, '돼', '‘되어’로 풀 수 있으면 ‘돼’로 씁니다.'],
  [/돼(?=(고|는|며|면|지(?![가-힣]*고기)|므로|어|었|기|도록|니|게))/g, '되', '‘되어’로 풀 수 없으면 ‘되’로 씁니다.'],
  [/않(?=\s?(되|돼|된|될|됨|됩|하|한|할|함|합|했))/g, '안 ', '뒤의 말을 부정할 때는 ‘안’을 씁니다.'],
  [/지\s?안(?=(고|은|는|을|음|습|아|았|으|도록|기|게|다(?![가-힣])))/g, '지 않', '‘-지 않-’으로 씁니다.'],
  [/몇일/g, '며칠', '‘며칠’이 바른 표기입니다.'],
  [/오랫만/g, '오랜만', ''], [/왠만/g, '웬만', ''], [/왠일/g, '웬일', ''], [/웬지/g, '왠지', '‘왜인지’의 준말입니다.'],
  [/(?<![가-힣])금새/g, '금세', '‘금시에’의 준말입니다.'], [/어의\s?없/g, '어이없', ''],
  [/역활/g, '역할', ''], [/희안(?=(한|하|히|해))/g, '희한', ''], [/설레임/g, '설렘', ''],
  [/([갈할볼올릴될킬낼])께(?=요|(?![가-힣]))/g, '$1게', '‘-ㄹ게’로 씁니다.'],
  [/일일히/g, '일일이', ''], [/깨끗히/g, '깨끗이', ''], [/곰곰히/g, '곰곰이', ''], [/번번히/g, '번번이', ''], [/틈틈히/g, '틈틈이', ''],
  [/꼼꼼이/g, '꼼꼼히', ''], [/솔직이/g, '솔직히', ''], [/철저이/g, '철저히', ''], [/면밀이/g, '면밀히', ''], [/신속이/g, '신속히', ''], [/정확이/g, '정확히', ''],
  [/갯수/g, '개수', '사이시옷을 쓰지 않습니다.'], [/댓가/g, '대가', '사이시옷을 쓰지 않습니다.'], [/싯가/g, '시가', '사이시옷을 쓰지 않습니다.'],
  [/촛점/g, '초점', '사이시옷을 쓰지 않습니다.'], [/헛점/g, '허점', '사이시옷을 쓰지 않습니다.'], [/잇점/g, '이점', '사이시옷을 쓰지 않습니다.'], [/소숫점/g, '소수점', '사이시옷을 쓰지 않습니다.'],
  [/머릿말/g, '머리말', ''], [/꼬릿말/g, '꼬리말', ''], [/인삿말/g, '인사말', ''], [/뒷처리/g, '뒤처리', ''], [/윗층/g, '위층', ''], [/전셋방/g, '전세방', ''],
  [/최대값/g, '최댓값', ''], [/최소값/g, '최솟값', ''],
  [/(?<![가-힣])(구지|궂이)(?![가-힣])/g, '굳이', ''], [/문안하/g, '무난하', ''], [/통털어/g, '통틀어', ''], [/짜집기/g, '짜깁기', ''],
  [/([있없])슴(?=[.,\s)]|$)/g, '$1음', '명사형은 ‘-음’입니다.'], [/([하되였했었있없])읍니다/g, '$1습니다', ''],
  [/[하함](므|으)로[써서](?![가-힣])/g, '함으로써', '수단을 나타낼 때는 ‘함으로써’입니다.'],
  [/안네(?=(?!의\s?일기)[가-힣]{0,2}(?![가-힣]))/g, '안내', ''], [/재출(?=(하|한|함|받|을|서류|기한|자(?![가-힣])|(?![가-힣])))/g, '제출', ''], [/게획/g, '계획', ''],
  [/계시판/g, '게시판', ''], [/계재/g, '게재', ''], [/휴계/g, '휴게', ''], [/개제(?=(하|한|함|됨|된|했|를|예정))/g, '게재', ''],
  [/(신문|홈페이지|누리집|게시판|공고란|소식지|관보)(에|란에)?(\s?)개재/g, '$1$2$3게재', '글을 싣는 것은 ‘게재’입니다.'],
  [/(효율성?|만족도|역량|인식|실효성|접근성|투명성|신뢰도?|경쟁력|생산성|이미지|편의|자긍심|위상)(을|를)?(\s?)재고/g, '$1$2$3제고', '수준을 높이는 것은 ‘제고’입니다.'],
  [/(카드|대금|요금|현금|계좌)(\s?)결재/g, '$1$2결제', '돈을 치르는 것은 ‘결제’입니다.'], [/결제(?=\s?(상신|문서|권자|라인|선(?![가-힣])|를 받|를 득))/g, '결재', '안건 승인은 ‘결재’입니다.'],
  [/수\s밖에/g, '수밖에', '‘밖에’는 앞말에 붙여 씁니다.'], [/([가-힣]) (입니다|입니까)(?![가-힣])/g, '$1$2', '‘입니다’는 앞말에 붙여 씁니다.'],
  [/([가-힣]{2})및(?=[\s가-힣])/g, '$1 및', '‘및’은 띄어 씁니다.'], [/([가-힣])기위(해|하여|한|함)/g, '$1기 위$2', '띄어 씁니다.'], [/뿐만아니라/g, '뿐만 아니라', '띄어 씁니다.'],
  [/([할될갈볼을줄쓸낼릴킬일])수(있|없)/g, '$1 수 $2', '의존명사 ‘수’는 띄어 씁니다.'], [/([할될갈볼을줄쓸낼릴킬일])수(?=\s(있|없))/g, '$1 수', '의존명사 ‘수’는 띄어 씁니다.'], [/([가-힣]) 수(있|없)(?=[가-힣])/g, '$1 수 $2', '띄어 씁니다.'],
  [/([가-힣]{2})(바랍니다|바람)(?=[.\s]|$)/g, (m, a, b) => /[을를]$/.test(a) || b === '바람' && !/(제출|참석|회신|협조|확인|참고|안내|조치|통보|송부)$/.test(a) ? m : `${a} ${b}`, '띄어 씁니다.'],
  [/상의(?=(군경|등급|처(?![가-힣])))/g, '상이', '보훈 용어는 ‘상이(傷痍)’입니다.'], [/보훈급영금|보훈금여금/g, '보훈급여금', ''], [/유공지(?=[가는를의에와])/g, '유공자', ''],
  [/을를|를을|은는|는은|이가(?=\s)|에에(?!서)|의의(?=\s)/g, m => m[0], '조사가 겹쳤습니다.'],
];
/* ── 2. 문맥에 따라 맞을 수도 있는 것 ── */
const MAYBE = [
  [/국가보훈처/g, '국가보훈부', '2023. 6. 5. 국가보훈부로 승격되었습니다. 그 이전 일이면 그대로 두세요.'],
  [/(안전행정부|행정자치부)/g, '행정안전부', '현재 명칭은 행정안전부입니다. 당시 명칭이면 그대로 두세요.'],
  [/([가-힣])던지(?=\s|,|$)/g, '$1든지', '선택을 나타내면 ‘-든지’, 지난 일이면 ‘-던지’입니다.'],
  [/들어난/g, '드러난', '알려진다는 뜻이면 ‘드러난’입니다.'], [/(?<![가-힣])일부로(?![가-힣])/g, '일부러', '‘고의로’의 뜻이면 ‘일부러’입니다.'],
  [/바램(?![가-힣]*색)/g, '바람', '‘원하는 것’의 뜻이면 ‘바람’입니다.'],
];
/* ── 보훈·행정 용어(사전에 없는 말) ── */
const VOCAB = new Set(('상군 보국 공상 공상군경 전상군경 순직군경 전몰군경 상이군경 무공 무공수훈자 보국수훈자 참전 유공자 국가유공자 독립유공자 참전유공자 특수임무유공자 보훈보상대상자 제대군인 고엽제 고엽제환자 후유의증 후유증 ' +
  '보훈 보훈부 보훈청 지방보훈청 보훈지청 지청 보훈관서 보훈병원 보훈회관 보훈단체 보훈급여금 보훈심사위원회 자력철 여입 과오급 미환수 장제 장제비 장제보조비 선순위 후순위 선순위유족 유족 수권자 서훈 상훈 상훈법 훈격 예우 예우법 현충 현충원 현충일 호국원 호국영령 순국선열 애국지사 ' +
  '안장 이장 봉안 묘비 근조기 영구용 유골함 비해당 요건심사 신체검사 재심신체검사 상이등급 등급기준미달 검진의뢰 대부 대부금 취업지원 교육지원 의료지원 위탁병원 생활조정수당 간호수당 영예수당 명예수당 무공영예수당 참전명예수당 사망일시금 생계지원금 이동보훈 ' +
  '메모보고 온나라 붙임 별첨 비고 금주 차주 전월 익월 누계 소계 총계 증감 진도율 진행률 집행률 발급률 회신 송부 이첩 시행 시행일 기안 결재 전결 대결 합의 협조 품의 지출결의 예산과목 세목 비목 산출내역 추진내용 추진사항 실시사항 예정사항 조치사항 유의사항 후속조치 광역단체 기초단체 지방정부 국민신문고 정보공개 행정심판 누리집 재택당직 엑셀 연번 천원 백만원 억원 년간 개월간').split(' '));
const PRE = /^[미비불재총전각본타고신구현매제]$/;
const JOSA = '(은|는|이|가|을|를|의|에|과|와|로|으로|도|만|에서|에게|까지|부터|이며|입니다|임|별로|별)?';
const SUF = new RegExp('^(팀|과|율|률|증|금|철|별|중|비|용|자|인|법|제|건|액|국|부|처|청|관|서|실|장|식|군|원|권|료|일|상|적|화|형|급|계|표|소|님|측|간|분|전|후|내|외|등|당|차|회|기|록|책|단|반|대|처|성|력|물|품|지|안|값|명|망|줄)' + JOSA + '$');

function run(paras, spell, ignored = new Set()){
  const out = [], cache = new Map();
  const known = w => { let v = cache.get(w); if (v === undefined) cache.set(w, v = VOCAB.has(w) || spell(w)); return v; };
  const vocabJosa = w => { const m = w.match(/^(.+?)(은|는|이|가|을|를|의|에|과|와|로|으로|도|만|에서|에게|까지|부터|이며|입니다|임|별)$/); return !!m && VOCAB.has(m[1]) && josaOk(m[1], m[2]); };
  const memo = new Map();
  function accept(w){ // 복합명사는 아는 말로 쪼개지는지 본다
    if (memo.has(w)) return memo.get(w);
    memo.set(w, false);
    let ok = known(w) || vocabJosa(w);
    for (let i = w.length - 1; !ok && i >= 1; i--){
      const a = w.slice(0, i), b = w.slice(i);
      if (i === 1 ? !PRE.test(a) || b.length < 2 : !known(a)) continue;
      ok = b.length === 1 || SUF.test(b) ? i > 1 && SUF.test(b) : accept(b);
      if (!ok && b.length >= 2) ok = accept(b);
    }
    memo.set(w, ok); return ok;
  }
  const add = (p, s, e, level, kind, fix, why) => {
    if (e <= s || ignored.has(paras[p].slice(s, e))) return;
    const hit = out.find(o => o.p === p && s < o.e && e > o.s);
    if (hit) return;
    out.push({p, s, e, level, kind, text: paras[p].slice(s, e), fix, why});
  };
  const freq = new Map(), words = [];
  paras.forEach((t, p) => { for (const m of t.matchAll(/[가-힣]+/g)){ freq.set(m[0], (freq.get(m[0]) || 0) + 1); words.push([p, m.index, m[0]]); } });
  const years = new Map();
  for (const t of paras) for (const m of t.matchAll(/(20\d\d)\s?[.년]/g)) years.set(+m[1], (years.get(+m[1]) || 0) + 1);
  const docYear = [...years].sort((a, b) => b[1] - a[1])[0]?.[0];

  paras.forEach((t, p) => {
    for (const [list, level] of [[TYPO, 'sure'], [MAYBE, 'maybe']]) for (const [re, to, why] of list) for (const m of t.matchAll(re)){
      const fix = typeof to === 'function' ? to(...m) : to.replace(/\$(\d)/g, (_, k) => m[k] ?? '');
      if (fix === m[0]) continue;
      // 낱말 단위로 넓혀 보여 준다
      let s = m.index, e = s + m[0].length; while (s > 0 && /[가-힣]/.test(t[s - 1])) s--; while (e < t.length && /[가-힣]/.test(t[e])) e++;
      add(p, s, e, level, level === 'sure' ? '맞춤법' : '표현', (t.slice(s, m.index) + fix + t.slice(m.index + m[0].length, e)).replace(/ {2,}/g, ' '), why || '바른 표기를 확인하세요.');
    }
    dates(t, p); symbols(t, p);
  });

  function dates(t, p){
    let prev = null;
    const re = /(?:(?<!\d)((?:19|20)\d\d)\s?[.년]\s?|(?<![\d.,]))(\d{1,2})\s?[.월]\s?(\d{1,2})(?!\d)(\s?[.일])?(?:\s?\(([월화수목금토일])\))?/g;
    for (const m of t.matchAll(re)){
      const [all, y, mo, da, end, wd] = m, s = m.index, e = s + all.length;
      if (!y && !wd && !(prev && /^[\s~∼～-]+$/.test(t.slice(prev.e, s))) && !(end && all.includes('월'))) continue; // 소수·항목번호 등은 날짜로 보지 않는다
      const year = y ? +y : prev?.year ?? docYear, M = +mo, D = +da;
      if (M < 1 || M > 12 || D < 1 || D > new Date(year || 2024, M, 0).getDate()){ add(p, s, e, 'sure', '날짜', '', `${year ? year + '년 ' : ''}${M}월 ${D}일은 없는 날짜입니다.`); continue; }
      if (wd && year){
        const real = '일월화수목금토'[new Date(year, M - 1, D).getDay()];
        if (real !== wd) add(p, s, e, y || prev ? 'sure' : 'maybe', '날짜', all.replace(`(${wd})`, `(${real})`), `${year}년 ${M}월 ${D}일은 ${real}요일입니다.`);
      }
      const now = {year, v: year * 10000 + M * 100 + D, s, e, y: !!y};
      if (prev && year && prev.year && /^\s*[~∼～]\s*$/.test(t.slice(prev.e, s)) && now.v < prev.v)
        add(p, s, e, y ? 'sure' : 'maybe', '날짜', '', '끝나는 날이 시작하는 날보다 앞섭니다.');
      if (y && /\./.test(all) && !end && !wd && !/^\s?[.일]/.test(t.slice(e))) add(p, s, e, 'maybe', '표기', all + '.', '날짜의 ‘일’ 뒤에도 마침표를 찍습니다.');
      prev = now;
    }
    for (const m of t.matchAll(/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])/g)) if (+m[1] > 24 || +m[2] > 59) add(p, m.index, m.index + m[0].length, 'maybe', '날짜', '', '없는 시각입니다.');
  }
  function symbols(t, p){
    const open = '([{「『【《〈“‘', close = ')]}」』】》〉”’', st = [];
    for (let i = 0; i < t.length; i++){
      const o = open.indexOf(t[i]), c = close.indexOf(t[i]);
      if (o >= 0) st.push([o, i]);
      else if (c >= 0){
        if (st.length && st[st.length - 1][0] === c) st.pop();
        else if (t[i] === ')' && /(^|[\s(,/])([가-힣]|\d{1,2}|[a-zA-Z])$/.test(t.slice(0, i)) || t[i] === '’') continue; // 1) 가) 같은 번호
        else add(p, i, i + 1, 'maybe', '문장부호', '', `여는 ‘${open[c]}’가 없습니다.`);
      }
    }
    for (const [o, i] of st) if (open[o] !== '‘') add(p, i, i + 1, 'maybe', '문장부호', '', `닫는 ‘${close[o]}’가 없습니다.`);
    for (const m of t.matchAll(/,\s?,|(?<!\.)\.\.(?!\.)|\s,(?=\s?[가-힣])/g)) add(p, m.index, m.index + m[0].length, 'maybe', '문장부호', m[0].trim()[0], '문장부호를 확인하세요.');
    for (const m of t.matchAll(/(?<![\d.,])(\d{4,},\d{3}|\d{1,3}(,\d{3})*,\d{4,})(?![\d,])/g)) add(p, m.index, m.index + m[0].length, 'sure', '숫자', Number(m[0].replace(/,/g, '')).toLocaleString('en-US'), '천 단위 쉼표 위치가 맞지 않습니다.');
    for (const m of t.matchAll(/(?<![가-힣])([가-힣]{2,})\s+\1(?![가-힣])/g)) add(p, m.index, m.index + m[0].length, 'maybe', '중복', m[1], '같은 말이 거듭 나옵니다.');
    for (const m of t.matchAll(/(?<![가-힣])(및|또는|등)\s+\1(?![가-힣])/g)) add(p, m.index, m.index + m[0].length, 'sure', '중복', m[1], '같은 말이 거듭 나옵니다.');
  }

  function slipOf(w){
    if (w.length < 3) return null;
    for (let n = w.length; n >= 3 && n >= w.length - 2; n--){ const stem = w.slice(0, n), rest = w.slice(n); if (rest && !new RegExp('^' + JOSA + '$').test(rest)) continue;
      for (const v of VOCAB) if (v.length === n && oneJamo(stem, v)) return [v + rest, 0]; }
    const c = [...freq].find(([c, n]) => n >= 3 && n > freq.get(w) * 2 && c.length === w.length && c[c.length - 1] === w[w.length - 1] && oneJamo(w, c));
    return c || null;
  }
  /* ── 3. 사전 검사 ── */
  const common = [...freq].filter(([w, n]) => n >= 2 && w.length >= 3);
  for (const [p, i, w] of words){
    const t = paras[p];
    if (w.length < 2 || /\d\s?$/.test(t.slice(0, i)) && w.length <= 3) continue; // 단위(건, 천원 등)
    if (known(w) || vocabJosa(w)) continue;
    const slip = slipOf(w); // 우연히 아는 말로 쪼개져도, 용어나 문서 속 잦은 말과 자모 하나만 다르면 알린다
    if (slip){ add(p, i, i + w.length, 'maybe', '비슷한 말', slip[0], slip[1] ? `이 문서에는 ‘${slip[0]}’(으)로 ${slip[1]}번 쓰였습니다.` : `‘${slip[0]}’을(를) 잘못 쓴 것인지 확인하세요.`); continue; }
    if (accept(w)) continue;
    const j = w.match(/^(.+)(은|는|이|가|을|를|과|와|로|으로)$/), swap = {은: '는', 는: '은', 이: '가', 가: '이', 을: '를', 를: '을', 과: '와', 와: '과', 로: '으로', 으로: '로'};
    if (j && j[1].length >= 2 && !josaOk(j[1], j[2]) && accept(j[1]) && accept(j[1] + swap[j[2]])){ add(p, i, i + w.length, 'sure', '조사', j[1] + swap[j[2]], `‘${j[1]}’ 뒤에는 조사 ‘${swap[j[2]]}’ 꼴이 맞습니다.`); continue; }
    const near = common.find(([c, n]) => n > freq.get(w) && c.length === w.length && accept(c) && [...c].filter((x, k) => x !== w[k]).length === 1);
    add(p, i, i + w.length, 'maybe', '사전에 없음', near ? near[0] : null, near ? `이 문서에는 ‘${near[0]}’(으)로 ${near[1]}번 쓰였습니다.` : '사전에 없는 말입니다. 이름이나 고유한 용어면 넘어가세요.');
  }
  return out.sort((a, b) => a.p - b.p || a.s - b.s);
}
function oneJamo(a, b){
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]){ const x = a.charCodeAt(i) - 0xAC00, y = b.charCodeAt(i) - 0xAC00;
    diff += (Math.floor(x / 588) !== Math.floor(y / 588)) + (Math.floor(x / 28) % 21 !== Math.floor(y / 28) % 21) + (x % 28 !== y % 28); if (diff > 1) return false; }
  return diff === 1;
}
function josaOk(stem, j){
  const k = jong(stem[stem.length - 1]); if (k < 0) return true;
  if (/^[은이을과]$/.test(j)) return k > 0; if (/^[는가를와]$/.test(j)) return k === 0;
  if (j === '으로') return k > 0 && k !== 8; if (j === '로') return k === 0 || k === 8; return true;
}
// 자모 차이가 작은 추천만 남긴다
function nearest(word, list){
  const nfd = s => [...s.normalize('NFD')], dist = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++){ let q = [i]; for (let k = 1; k <= b.length; k++) q[k] = Math.min(q[k - 1] + 1, r[k] + 1, r[k - 1] + (a[i - 1] !== b[k - 1])); r = q; } return r[b.length]; };
  return list.map(x => x.normalize('NFC')).map(x => [x, dist(nfd(word), nfd(x))]).filter(([x, n]) => n > 0 && n <= 2).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
}
return {run, nearest};
})();
if (typeof module !== 'undefined') module.exports = Checker;
