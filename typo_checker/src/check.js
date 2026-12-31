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
  [/하사관(?!후보생)/g, '부사관', '지금 명칭은 부사관입니다. 옛 문서의 내용을 옮긴 것이면 그대로 두세요.'],
  [/근무공로훈장/g, '보국훈장', '지금 명칭은 보국훈장입니다. 당시 훈장 이름이면 그대로 두세요.'],
  [/(안전행정부|행정자치부)/g, '행정안전부', '현재 명칭은 행정안전부입니다. 당시 명칭이면 그대로 두세요.'],
  [/([가-힣])던지(?=\s|,|$)/g, '$1든지', '선택을 나타내면 ‘-든지’, 지난 일이면 ‘-던지’입니다.'],
  [/들어난/g, '드러난', '알려진다는 뜻이면 ‘드러난’입니다.'], [/(?<![가-힣])일부로(?![가-힣])/g, '일부러', '‘고의로’의 뜻이면 ‘일부러’입니다.'],
  [/바램(?![가-힣]*색)/g, '바람', '‘원하는 것’의 뜻이면 ‘바람’입니다.'],
];
/* ── 보훈·행정 용어(사전에 없는 말) ── */
const VOCAB = new Set(('상군 보국 공상 공상군경 전상군경 순직군경 전몰군경 상이군경 무공 무공수훈자 보국수훈자 참전 유공자 국가유공자 독립유공자 참전유공자 특수임무유공자 보훈보상대상자 제대군인 고엽제 고엽제환자 후유의증 후유증 ' +
  '보훈 보훈부 보훈청 지방보훈청 보훈지청 지청 보훈관서 보훈병원 보훈회관 보훈단체 보훈급여금 보훈심사위원회 자력철 여입 과오급 미환수 장제 장제비 장제보조비 선순위 후순위 선순위유족 유족 수권자 서훈 훈장 포장 표창 기장 상훈 상훈법 훈격 예우 예우법 현충 현충원 현충일 호국원 호국영령 순국선열 애국지사 ' +
  '안장 이장 봉안 묘비 근조기 영구용 유골함 비해당 요건심사 신체검사 재심신체검사 상이등급 등급기준미달 검진의뢰 대부 대부금 취업지원 교육지원 의료지원 위탁병원 생활조정수당 간호수당 영예수당 명예수당 무공영예수당 참전명예수당 사망일시금 생계지원금 이동보훈 ' +
  '호우 호우경보 호우주의보 태풍경보 태풍주의보 대설경보 대설주의보 강풍경보 강풍주의보 한파경보 한파주의보 폭염경보 폭염주의보 재난문자 메모보고 온나라 붙임 별첨 비고 금주 차주 전월 익월 누계 소계 총계 증감 진도율 진행률 집행률 발급률 회신 송부 이첩 시행 시행일 기안 결재 전결 대결 합의 협조 품의 지출결의 예산과목 세목 비목 산출내역 추진내용 추진사항 실시사항 예정사항 조치사항 유의사항 후속조치 광역단체 기초단체 지방정부 국민신문고 정보공개 행정심판 누리집 재택당직 엑셀 연번 천원 백만원 억원 년간 개월간').split(' '));
/* ── 의학용어: medical.txt(오타 추천에도 씀), medical_more.txt(통과용) ── */
const TERMS = globalThis.CheckerTerms || {main: '', more: '', bohun: '', law: '', names: ''}, words_ = t => t.split('\n').filter(l => l[0] !== '#').join(' ').split(/\s+/).filter(Boolean);
for (const w of [...words_(TERMS.main), ...words_(TERMS.bohun)]) VOCAB.add(w);
const MORE = new Set([...words_(TERMS.more), ...words_(TERMS.law)]);
/* ── 법령 이름: 띄어쓰기를 뺀 꼴 → 바른 꼴들 ── */
const pack = t => t.replace(/[\sㆍ·∙・]/g, ''), LAWS = new Map();
for (const n of TERMS.names.split('\n').filter(Boolean)) LAWS.set(pack(n), [...(LAWS.get(pack(n)) || []), n]);
const LONG = [...LAWS.keys()].filter(k => k.length >= 12 && /법률$/.test(k)).sort((a, b) => b.length - a.length);
/* ── 행정 문서에서 흔한 두 글자 말: 이 말과 자모 하나만 다른 드문 말은 의심한다 ── */
const COMMON = new Set(('가능 가입 가족 감면 감사 강화 개선 개인 개정 개최 거주 건강 검사 검토 결과 결산 결재 결정 결제 경과 경우 계속 계약 계좌 계획 고객 고시 공개 공고 공공 공무 공문 공사 공유 공적 과제 관계 관내 관련 관리 관할 교부 교육 구분 구성 구축 국가 국립 국민 권고 권리 규정 규칙 근거 근로 근무 금액 기간 기관 기념 기록 기본 기준 기타 기한 ' +
  '납부 내부 내역 내용 노인 누계 단계 단체 담당 당직 대상 대장 대책 대표 도입 독립 동의 등급 등록 등본 마감 매월 면제 명단 명예 모집 목록 목적 묘지 문서 문의 물품 미납 민원 반납 반영 발굴 발급 발생 발송 발표 방문 방법 방안 방침 배부 배우 배정 배치 법령 법률 변경 변동 별도 병원 보건 보고 보관 보상 보완 보조 보증 보험 보호 복지 본인 부과 부담 부서 부양 분기 분류 비용 비율 ' +
  '사망 사무 사업 사용 사유 사전 사항 사회 산정 상담 상이 상환 생계 생년 생활 서류 서면 서비 서식 선발 선정 설명 설치 성명 세부 소득 소속 소송 수급 수당 수령 수리 수립 수수 수행 승계 승인 시설 시스 시작 시청 시행 신고 신규 신분 신상 신설 신속 신원 신청 신체 실시 실적 심사 심의 안내 안전 안장 업무 여부 역량 연계 연금 연락 연장 열람 영수 예방 예산 예약 예외 예우 예정 완료 외부 요건 요구 요청 우편 운영 운전 위반 위원 위임 위탁 유공 유의 유족 유지 의견 의결 의료 의뢰 이관 이력 이송 이용 이행 인계 인사 인상 인원 인정 일반 일자 일정 임시 입금 입력 ' +
  '자격 자녀 자료 자치 작성 장례 장애 재산 재정 재직 전국 전달 전산 전입 전자 전출 전화 절차 점검 접수 정기 정보 정산 정책 제공 제도 제외 제정 제출 제한 조건 조사 조정 조치 조회 종료 주민 주소 준비 중복 증가 증명 증서 지급 지방 지연 지원 지정 지출 직원 직접 진단 진료 진행 집행 차량 참가 참고 참석 참여 채용 처리 처분 철저 첨부 청구 체계 초과 총액 추가 추진 추천 출력 출장 취득 취소 취업 치료 탈락 통계 통보 통지 통합 특별 특수 판정 편성 평가 폐기 포상 포함 필요 해당 해제 행사 행정 현장 현황 협력 협의 협조 홍보 확대 확보 확인 환급 환수 활동 활용 회계 회수 회신 회의 후속').split(' '));
/* 위 말과 비슷하지만 실제로 자주 쓰는 말(의심하지 않음). 낱말 빈도: wordfreq (CC BY-SA 4.0) */
const USUAL = '가격가량가사가시가정가치감당감상감소감시감자강사강하개념개설개성개시개월개입거두거리거부거인거지건가게시겨우경계경고경관경기경제경주계곡계기계산계시계정고개고기고문고백고서고소고유고정고지공기공동공부공정공주공지공짜공통공포과정관찰관한관해광고교수구간구리구멍구속구입규제그거그분근처기능기반기부기분기사기온기운기원기자기존기차기획나무나치남부내장노조누가누구누리니스단장대사대선대요대우대중도시동료동지디스로고리스마녀마치매우매일매장매치머리면서모시모험무리무지문제미스반갑반응반전발행방송배구배운버리변형별로보도보안보장보존봉사봐서부리부부부분부상부수부스부정부처부천부터분리분양불과비록비상비서비치비행뿌리사건사격사랑사막사법사상사설사양사이사장사정사진사퇴산업상관상당상무상업상위상황생기생명서로서명서버서부선고선박선출설정성경성인세계세우소리소비소설소수소스소식소유소통손상수단수면수사수상수술수십수업수영수용수입수지수집수천수치순서순수스리승진시각시간시사시선시원시장시절시체식사신기신문신발신부신사신선신성신앙신인신장신호실수실전실행심하아내아무안정압력애인애정야구야지어지여우여지여행연구연극연기연료연방연상연예열정영원영장영주예상예수예의예전완전요약요원요정우리우수우정운명운용원고원리원장위한유기유료유리유산유아유용유저유치유통유행유혹의원의지의회이건이동이사이상이성이외이자이해인가인구인권인기인력인생인쇄인수인연인용인종인증인하일까일단일본일산일상일시일원일제일종일지임금임기임상임신입사입원입자자국자극자기자라자르자리자산자연자원자유자정자체장기장르장치재난재단재료재판저기저리저자저주전기전반전북전사전선전신전이전주전차전파전하전해전혀전환전후점수점점점차정규정도정리정부정비정상정신정지정착정치정한제안제어제이제조조기조리조선조성조언조이조절조종조지조직조차조카조화종교종류종합주가주도주로주문주사주연주인중독증거지갑지금지도지불지붕지사지상지역지인지적지점직업직전진다진리진상진입진정진출진화진흥집단차리참조창고창문채우천국청주초기최소최신추구추첨취임치르코치키스타격타입토지통과통로통제통치통하통한폐지포기포장포항표기표지한계한정합의해방해상해져행성허리현금현상혐의형사호수화제확신회사흑인';
const RARE = '가늘가속가옥가용가인가죽가축가혹각성간사간장감수감싸강좌강해개관개원개장개종개체개표개헌거시거제건국걸치견고견제결단결성경사경산경위경유경이경정고고고리고무고비고사고선고성고속고수고액고인고조고집고치공과공구공군공대공로공모공산공상공세공수공시공예공자공작공조공직공채공화과시과자관대관료관제관하교구교역교인교정교제구상구석구약구운구인구제구청구출구한국기국사귀속귀족귀한그간근래기각기만기성기스기아기인기하꼬집꾸리나인내요내주냉정노사노원농사놓인다녀단가단과단기단정단추당당당진대강대교대부대성대역대인대입대치대포대피대항더비도사도장돌입동계동공동급동문동사동아동요동이동적등극로건로사리본리타마담마지매직명수명의모건모인모호무당무성문어문예미남미용미정미지민사민속민정바치반경반기반역반장받침발동발상발포발효방면방영방치배당배리배분배상배수배양배역배울배워배제배지배후번영법무변기변명보강보그보로보살보인보전보정보좌복제복직본관봉인봉지부가부당부러부류부속부숴부시부진부치부호분과분비비방비스비욘비우비유사당사료사리사립사마사면사명사모사물사방사부사비사수사스사와사위사육사의사죄사주사치사쿠사탕사학사형사후삼가상기상단상시상어상용상의상인상임상정상한상회새우생겨생사서기서리서민서브서신서연선명선반선비선상선원선장선전선점선체설령설리설비성기성령성비성형세리세무세분세스세정소관소극소독소동소령소망소생소소소시소용소정소집소총소행송이송환수강수다수달수동수량수련수렴수로수료수명수분수비수성수소수송수습수시수유수장수주수축수평순정스무시그시급시당시드시력시리시립시비시상시세시속시술시시시연시정시크시트시흥식스신가신곡신데신도신랑신생신세신작신조실기실리실명실사실상실점실정실지실체심상심야아부아산아우아유아지아치악성안개안건안나안방알람암시야외양수어뢰어리어부어우여건여관여보여수여정여주연고연동연수연정연중영구영예예기예선예지오구오산오우오지온전와우완수왜지외계외관외우외주요가요괴요지욕구용수우산우연우지우현원내원료원사원전원정위력위안유골유니유독유동유력유방유어유우유이유적유정유죄유진유키육지응급의류의리의외의의이긴이념이룩이륙이소이스이왕이요이의이지이타인과인내인다인삼인성인승인자인장인접인체일가일간일관일방일요일전일행임용임원임의입시자각자네자니자루자비자사자요자지자처자취자칭작정잔치장내장녀장담장래장려장로장성장이재건재외재우재질저건저격저분적자전격전곡전과전구전날전단전담전당전보전수전술전압전임전작전장전제전지전철전한접시정교정국정맥정복정서정선정수정시정액정오정자정차정화제대제독제동제물제보제사제의제치조공조니조던조상조세조수조장조조종로종사죄수주립주방주스주시주축주한주행중기중산중소줘도증세증시증인지겹지면지민지성지울지워지웠지장지청지치직권진로진한진해쪽지차녀차분참모참사참으창구채소처지처치철거첨가청산체리총무추리춘천출자치가치과치러치루치타친분캐치코인타락탐사태우터리투수특사티스파격파기파업패치피스하계하치학대항문해답해산해선해역해지해체해치행보행하현행호의혼인화보확고확진환장회귀회식횟수후손후진훈장휴지가감가곡가관가늠가독가망가본가부가성가업가이가전가제가주가증가타가한감마감명갑부강과강우강직강호개당개신개연개운개점개진개천개회거사거즈건달건장검도검소검수게인격정견과결사결선결손결장결전결절결점경구경부경수경외경원경의경적경추경화계간계략계부계양계주고공고국고니고미고부고분고삐고상고스고신고심고약고이고제고증고택고함골문공경공교공덕공보공석공소공여공저공전공차공해과부과분과세과속과육과한관례괴수괴인괴한교관교무교배교보교본교시교우교주교지구가구국구급구립구문구민구부구수구시구정구주구진구천구타구획국감국고국과국교국면국문국빈국인국자군기군내군무군민군비귀인규약그인그제근교근소금사금색금욕금토기가기갑기강기권기근기다기단기독기라기력기로기복기선기시기안기약기연기염기용기입기전기정기제기탁기판기함기행기현기혼까치꺼리꼬인꼬치꼭지꾸민나감나부남사남여내구내력내보내분내비내상내수내연내정내치너리너비노고노린노부노상노시노안노역노이노정노회녹지농지높인누수능가다량다용단테담가담낭담담담사담장대당대망대산대생대승대용대자대작대파대패더리도관도립도의도인도일도정도치도표도회동무동우동위두리등반등분때우떨치똥개로시루가루리루소루수리원마가마무마유만장매상매정면세면장명가명과명당명반명산명이명제모사모지모진모질모함몸집묘기묘미묘비무가무급무민무속무수무진문사문수문전물의미나미연미행민서밀정바우반동반문반송반열발길발색발성방범방산방심방언방직방탄방한방화배관배기배선배아배움배웅배차배추백지벽지변성변인변장변제변종별표병가병단병동병우보가보보보부보사보선보성보소보시보온보우보원보즈복고복리본상본연본원본지본진볼지봉건봉고봉안봉합부계부고부관부교부귀부기부령부사부설부셔부야부어부영부응부조부축부화북서분개분경분교분담분유분전분지불굴비고비관비료비엘비열비원비정비준비타비호사구사담사량사령사만사미사선사오사외사요사우사적사절사족사천사투사하사해사행산고산발산성산속산장산적산전산중산청살생상계상디상명상법상아상암상우상일상지상피상현상화상훈새장생가서당서문서빙서이서정서지서치서현석류석면선방선별선불선적선종선화성구성년성병성산성정성환세공세도세면세바세브세비세속세수세용셰리소고소공소급소드소사소상소성소인소작소치소호속속손발송년수가수갑수경수계수구수금수긍수기수두수라수레수려수력수렵수르수미수민수서수세수속수순수스수식수양수이수작수전수진수해수회스스승가승급승기시료시르시무시방시부시브시소시식시의시자시전시즈시타시프시한시해식상신공신구신단신변신보신서신스신시신안신의신정신차신창신천신항실비실세실신실직심바심산심오씨방아구아녀아용아의아임아편악장안대안락안료안중암사암석앞장애견애용애원야산야행어구어류어용어원어의어주언사업주에구에도에지여력여분여의여장여쭈역장연가연강연경연례연사연성연작연전연제열도열라열량열림열반염장영계영과영락영사영서영세예견예부예사예성예용예원예장예절예종예찬예후오공오사오송오용오인오행오호와구완장왜구외무외신외지외투요거요것요기요우용건우가우성우영우우우의우진우천운정원금원상위산위암위엄위업위인유경유고유관유광유구유미유부유비유속유시유야유예유유유자유주유즈유희윤상윤지은사은상은정응수의경의례의약의용의정이견이계이공이군이권이방이본이부이승이양이완이우이원이율이임이종이준익사인강인고인단인마인방인분인서인세인스인시인파일라일용일절일조일주일차임계임관임사임실임자임정임지입김입상자객자결자급자나자도자러자력자민자성자소자시자용자이자전자초자칫자키자회장가장대장문장보장안장어장외장유장해장화재민재방재상재선재연재원재인재적재치재회저급적국적기적성적출전가전각전갈전극전라전말전업전일전정전조전집전할절기절하점거점보점자점토점화정가정계정구정단정모정미정사정이정조정찬정판정호젖산제격제고제곱제노제다제단제드제모제반제방제소제원제전제철제청제하제현제회져도조군조급조끼조나조도조디조라조미조산조서조소조쉬조시조아조연조원조인조처조타종가종기종래종묘죠지주공주노주당주리주미주보주신주원주정주조주치주토주포준영준이증강증기증산증설증자증평지간지관지그지극지근지단지당지력지망지바지반지병지산지소지스지안지영지운지은지칠지팡지현지회직급직행진국진급진담진사진안진원진자진형차고차용착석참나참선참외참호창가창법처소처진천리천부천자천정철분철자철제청명청부체가체구체외초고초교초상초소초속초인초조초회총계총구총애총합추계추력추수추자추장추하추행축가출가출격출중출품출항취조츠리치리친정커리커비케도코시콩고쿠리키타타치태산토사토시토치통사통진통학통할퇴계투과투리특구파전파치패기패인페기편승평강평단평원폐교포고포시포치표상푸리풀장피력피타피한필자필적하녀하수하의한수한영한전항법항이해다해동해부해사해수해용해인해자해저해주해직행세행시행장행적행차허비헌장헌정현경현성현수현의현자현정현제현종혈장협소형수혜정호사호송호시호정호조호호혼수홍조화신화인환대활보황동황사회가회개회고회기회당회부회선회심회유후리후송후식후천흥정히스'; // 홀로 쓰이면 두고, 복합어 속에서만 의심한다
const inList = (list, w) => { for (let i = 0; i < list.length; i += 2) if (list[i] === w[0] && list[i + 1] === w[1]) return true; return false; };
const PRE = /^[미비불재총전각본타고신구현매제]$/;
const JOSA = '(은|는|이|가|을|를|의|에|과|와|로|으로|도|만|에서|에게|까지|부터|이며|입니다|임|별로|별)?';
const SUF = new RegExp('^(팀|과|율|률|증|금|철|별|중|비|용|자|인|법|제|건|액|국|부|처|청|관|서|실|장|식|군|원|권|료|일|상|적|화|형|급|계|표|소|님|측|간|분|전|후|내|외|등|당|차|회|기|록|책|단|반|대|처|성|력|물|품|지|안|값|명|망|줄|하|술)' + JOSA + '$');

function run(paras, spell, mine = new Set()){
  const inVocab = w => VOCAB.has(w) || MORE.has(w) || mine.has(w), targets = [...VOCAB, ...mine], bySize = new Map();
  for (const v of targets) bySize.has(v.length) ? bySize.get(v.length).push(v) : bySize.set(v.length, [v]);
  const out = [], cache = new Map();
  const known = w => { let v = cache.get(w); if (v === undefined) cache.set(w, v = inVocab(w) || spell(w)); return v; };
  const vocabJosa = w => { const m = w.match(/^(.+?)(은|는|이|가|을|를|의|에|과|와|로|으로|도|만|에서|에게|까지|부터|에게는|에는|까지의|이나|나|이고|인|으로서|로서|이라는|라는|이란|란|이며|입니다|임|별로|별|등|등을|등의|등에|등이|등은|된|할|하는|한|하고|하여)$/); return !!m && inVocab(m[1]) && josaOk(m[1], m[2]); };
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
    if (e <= s || mine.has(paras[p].slice(s, e))) return;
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
    laws(t, p);
    for (const [list, level] of [[TYPO, 'sure'], [MAYBE, 'maybe']]) for (const [re, to, why] of list) for (const m of t.matchAll(re)){
      const fix = typeof to === 'function' ? to(...m) : to.replace(/\$(\d)/g, (_, k) => m[k] ?? '');
      if (fix === m[0]) continue;
      // 낱말 단위로 넓혀 보여 준다
      let s = m.index, e = s + m[0].length; while (s > 0 && /[가-힣]/.test(t[s - 1])) s--; while (e < t.length && /[가-힣]/.test(t[e])) e++;
      if (why === '조사가 겹쳤습니다.'){ const w = t.slice(s, e); let ok = inVocab(w) || vocabJosa(w); for (let n = 3; !ok && n <= w.length; n++) ok = spell(w.slice(-n)); if (ok) continue; } // 협의의, 나이가
      add(p, s, e, level, level === 'sure' ? '맞춤법' : '표현', (t.slice(s, m.index) + fix + t.slice(m.index + m[0].length, e)).replace(/ {2,}/g, ' '), why || '바른 표기를 확인하세요.');
    }
    dates(t, p); symbols(t, p);
  });

  function laws(t, p){
    const dot = a => a.replace(/[ㆍ·∙・]/g, 'ㆍ').replace(/\s+/g, ' '), same = (a, b) => dot(a) === dot(b);
    const say = (s, e, names) => add(p, s, e, 'maybe', '법령 이름', names[0], '법령의 바른 이름은 ‘' + names[0] + '’입니다. 옛 이름을 일부러 쓴 것이면 그대로 두세요.');
    for (const m of t.matchAll(/「([^」]{4,80})」/g)){
      const name = m[1].replace(/\s*(시행령|시행규칙)?\s*$/, ''), k = pack(name), s = m.index + 1, e = s + name.length; if (!/법률?$/.test(k)) continue;
      const hit = LAWS.get(k); if (hit){ if ((k.length >= 12 || /보훈|유공|제대군인|고엽제/.test(k)) && !hit.some(n => same(name, n))) say(s, e, hit); continue; }
      if (k.length < 10) continue;
      const near = LONG.filter(x => Math.abs(x.length - k.length) <= 2 && far(x, k) <= 2); if (near.length) say(s, e, LAWS.get(near[0]));
    }
    if (!/법\s?률/.test(t)) return;
    const at = [...t].flatMap((c, i) => /[\sㆍ·∙・]/.test(c) ? [] : [i]), flat = pack(t); if (at.length !== flat.length) return;
    for (const k of LONG) for (let i = flat.indexOf(k); i >= 0; i = flat.indexOf(k, i + 1)){
      const s = at[i], e = at[i + k.length - 1] + 1; if (s && /[가-힣]/.test(t[s - 1])) continue;
      if (!LAWS.get(k).some(n => same(t.slice(s, e), n))) say(s, e, LAWS.get(k)); }
  }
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
    const dash = '숫자 앞에 있어 줄표(-)가 깨진 것으로 보입니다. (예: 국가기록원 대전분원-8811) 원래 자료를 확인하세요.';
    for (const m of t.matchAll(/(?<=[가-힣\d)\]」』])\?(?=\d)|(?<=[가-힣\d)\]」』] )\?(?= ?\d)/g)) add(p, m.index, m.index + 1, 'maybe', '깨진 줄표', '-', dash);
    for (const m of t.matchAll(/？/g)){ const left = t.slice(0, m.index), right = t.slice(m.index + 1);
      if (/[가-힣\d)\]」』] ?$/.test(left) && /^ ?\d/.test(right) && !(/^ /.test(right) && /(까|요|나|가|니|냐|지|죠)$/.test(left))){ add(p, m.index, m.index + 1, 'maybe', '깨진 줄표', '-', dash); continue; }
      const ask = /(까|요|나|가|니|냐|지|죠)$/.test(t.slice(0, m.index)) && !/^[가-힣]/.test(t.slice(m.index + 1));
      add(p, m.index, m.index + 1, 'maybe', ask ? '전각 물음표' : '깨진 기호', ask ? '?' : '', ask ? '폭이 넓은 물음표(전각)입니다. 보통 물음표로 바꾸는 것이 좋습니다.' : '폭이 넓은 물음표(전각)입니다. 다른 기호가 복사·변환 중에 깨진 자국일 수 있으니 원래 자료를 확인하세요.'); }
    for (const m of t.matchAll(/(?<=[가-힣)\]」』])\?(?=[가-힣])|\?{2,}/g)) add(p, m.index, m.index + m[0].length, 'maybe', '깨진 기호', '', '글 가운데에 물음표가 있습니다. 가운뎃점(·) 같은 기호가 깨진 자국일 수 있으니 원래 자료를 확인하세요.');
    for (const m of t.matchAll(/[\uFFFD\u200B-\u200F\uFEFF\u00AD]|\p{Co}/gu)) if (!/\p{Co}/u.test(m[0]) || t.slice(0, m.index).trim()) // 글머리에 쓴 한글 전용 기호는 그대로 둔다
      add(p, m.index, m.index + m[0].length, 'maybe', '깨진 기호', '', '한글 전용 기호이거나 보이지 않는 글자입니다. 다른 프로그램이나 전산에 옮기면 물음표나 빈칸으로 바뀔 수 있습니다.');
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

  // 아는 말로 풀리지 않는 말 속에서, 긴 용어와 글자 하나만 다른 부분을 찾는다 (크레아닌 → 크레아티닌)
  function partOf(w){
    let best = null;
    for (const v of targets) if (v.length >= 4 && v.length <= w.length + 1 && (!best || v.length > best[1].length)) for (let n = v.length - 1; n <= v.length + 1; n++) for (let i = 0; i + n <= w.length; i++){
      const a = w.slice(i, i + n); if (a[0] !== v[0] && !oneJamo(a[0], v[0])) continue;
      if (n === v.length ? [...a].filter((c, k) => c !== v[k]).length === 1 : oneSyllable(a, v)){ const fix = w.slice(0, i) + v + w.slice(i + n); if (accept(fix)) best = [fix, v]; }
    }
    return best;
  }
  // 복합어의 두 글자 조각 하나가 흔한 말이 아니고, 바꾸면 흔한 말이 되는지 본다
  function doubt(w){
    if (w.length < 4) return null;
    const cut = [];
    (function split(i, parts){ if (cut.length > 40) return; if (i === w.length) return void cut.push(parts);
      const rest = w.slice(i); if (i && SUF.test(rest)) cut.push([...parts, [i, rest, 1]]);
      for (let n = Math.min(rest.length, 6); n >= 2; n--){ const b = rest.slice(0, n); if (known(b)) split(i + n, [...parts, [i, b, 0]]); }
    })(0, []);
    if (PRE.test(w[0]) && COMMON.has(w.slice(1, 3)) && accept(w.slice(1))) return null; // 미지원 = 미+지원
    const base = b => { const m = b.match(new RegExp('^(..)' + JOSA + '$')); return m ? m[1] : b; };
    const fine = ([, b, suf]) => suf || COMMON.has(base(b)) || inVocab(b) || inVocab(base(b)) || inList(USUAL, base(b)) || base(b).length > 2;
    if (!cut.length || cut.some(c => c.every(fine))) return null;
    for (const c of cut){
      const odd = c.filter(x => !fine(x)); if (odd.length !== 1 || !c.some(x => x !== odd[0] && !x[2] && fine(x))) continue;
      const [at, b] = odd[0], stem = base(b), to = [...COMMON].filter(x => oneJamo(stem, x));
      if (to.length) return [stem, to.map(x => w.slice(0, at) + x + w.slice(at + 2)), to];
    }
    return null;
  }
  function slipOf(w){
    if (w.length < 3) return null;
    for (let n = w.length; n >= 3 && n >= w.length - 2; n--){ const stem = w.slice(0, n), rest = w.slice(n); if (rest && !new RegExp('^' + JOSA + '$').test(rest)) continue;
      for (const v of bySize.get(n) || []) if (oneJamo(stem, v)) return [v + rest, 0]; }
    const c = [...freq].find(([c, n]) => n >= 3 && n > freq.get(w) * 2 && c.length === w.length && c[c.length - 1] === w[w.length - 1] && oneJamo(w, c));
    return c || null;
  }
  /* ── 3. 사전 검사 ── */
  const common = [...freq].filter(([w, n]) => n >= 2 && w.length >= 3);
  for (const [p, i, w] of words){
    const t = paras[p];
    if (w.length < 2 || /\d\s?$/.test(t.slice(0, i)) && (w.length <= 3 || /^[가-힣]{1,2}([가-하]목)?(까지|부터|에서|마다|보다|으로|이며|이고|이상|이하|미만)?(의|은|는|만|도|에|을|를|이|가|과|와)?$/.test(w))) continue; // 단위(건, 천원 등)
    if (vocabJosa(w) || inVocab(w) || /^[가-하]목(까지|부터|에서)?(의|은|는|에|을|과|이나)?$/.test(w)) continue;
    const flag = d => add(p, i, i + w.length, 'maybe', '의심', d[1].join(' / '), `‘${d[0]}’은(는) 있는 말이지만 이런 문서에는 드뭅니다. ${d[2].map(x => `‘${x}’`).join(' 또는 ')}을(를) 잘못 쓴 것인지 확인하세요.`);
    const slip = slipOf(w); // 우연히 아는 말로 풀려도, 용어나 문서 속 잦은 말과 자모 하나만 다르면 알린다
    if (slip && (!known(w) || w.length >= 4 && !slip[1])){
      const more = accept(w) ? null : partOf(w), fixes = [...new Set([slip[0], more?.[0]].filter(Boolean))];
      add(p, i, i + w.length, 'maybe', '비슷한 말', fixes.join(' / '), slip[1] ? `이 문서에는 ‘${slip[0]}’(으)로 ${slip[1]}번 쓰였습니다.` : `${fixes.map(x => `‘${x}’`).join(' 또는 ')}을(를) 잘못 쓴 것인지 확인하세요.`); continue; }
    if (known(w)){ // 띄어 쓴 ‘전산 발굽’처럼 홀로 쓰인 드문 말
      const m = w.match(new RegExp('^(..)' + JOSA + '$')), b = m && m[1];
      if (b && (!m[2] || josaOk(b, m[2])) && spell(b) && spell(b + '을') !== spell(b + '를') && !COMMON.has(b) && !VOCAB.has(b) && !COMMON.has(w) && !inList(USUAL, b) && !inList(RARE, b) && freq.get(w) < 3){
        const to = [...COMMON].filter(x => oneJamo(b, x)); if (to.length) flag([b, to.map(x => x + w.slice(2)), to]); }
      continue;
    }
    if (accept(w)){
      const d = doubt(w); // 발굽 → 발급처럼 실제 낱말이지만 문맥상 의심스러운 것
if (d) flag(d);
      continue;
    }
    const j = w.match(/^(.+)(은|는|이|가|을|를|과|와|로|으로)$/), swap = {은: '는', 는: '은', 이: '가', 가: '이', 을: '를', 를: '을', 과: '와', 와: '과', 로: '으로', 으로: '로'};
    if (j && j[1].length >= 2 && !josaOk(j[1], j[2]) && accept(j[1]) && accept(j[1] + swap[j[2]])){ add(p, i, i + w.length, 'sure', '조사', j[1] + swap[j[2]], `‘${j[1]}’ 뒤에는 조사 ‘${swap[j[2]]}’ 꼴이 맞습니다.`); continue; }
    const part = partOf(w); if (part){ add(p, i, i + w.length, 'maybe', '비슷한 말', part[0], `‘${part[1]}’을(를) 잘못 쓴 것인지 확인하세요.`); continue; }
    const near = common.find(([c, n]) => n > freq.get(w) && c.length === w.length && accept(c) && [...c].filter((x, k) => x !== w[k]).length === 1);
    add(p, i, i + w.length, 'maybe', '사전에 없음', near ? near[0] : null, near ? `이 문서에는 ‘${near[0]}’(으)로 ${near[1]}번 쓰였습니다.` : '사전에 없는 말입니다. 이름이나 고유한 용어면 넘어가세요.');
  }
  return out.sort((a, b) => a.p - b.p || a.s - b.s);
}
function far(a, b){ // 글자 단위로 몇 군데 다른가
  let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++){ const q = [i]; for (let k = 1; k <= b.length; k++) q[k] = Math.min(q[k - 1] + 1, r[k] + 1, r[k - 1] + (a[i - 1] !== b[k - 1])); r = q; } return r[b.length]; }
function oneSyllable(a, b){ // 한 글자가 빠지거나 더 들어감
  const [s, l] = a.length < b.length ? [a, b] : [b, a]; let i = 0; while (i < s.length && s[i] === l[i]) i++; return s.slice(i) === l.slice(i + 1);
}
// ‘크레아티닌이’처럼 조사가 붙은 말에서 용어만 떼어 낸다
function stem(w){ const m = w.match(/^(.{3,}?)(은|는|이|가|을|를|의|에|과|와|로|으로|도|에서|까지|부터)$/); return m && josaOk(m[1], m[2]) ? m[1] : w; }
function oneJamo(a, b){
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]){ const x = a.charCodeAt(i) - 0xAC00, y = b.charCodeAt(i) - 0xAC00;
    diff += (Math.floor(x / 588) !== Math.floor(y / 588)) + (Math.floor(x / 28) % 21 !== Math.floor(y / 28) % 21) + (x % 28 !== y % 28); if (diff > 1) return false; }
  return diff === 1;
}
function josaOk(stem, j){
  const k = jong(stem[stem.length - 1]); if (k < 0) return true;
  if (/^([은이을과인]|이며|이나|이고|이란|이라는)$/.test(j)) return k > 0; if (/^([는가를와나란]|라는)$/.test(j)) return k === 0;
  if (j === '로서') return k === 0 || k === 8; if (j === '으로서') return k > 0 && k !== 8;
  if (j === '으로') return k > 0 && k !== 8; if (j === '로') return k === 0 || k === 8; return true;
}
// 자모 차이가 작은 추천만 남긴다
function nearest(word, list){
  const nfd = s => [...s.normalize('NFD')], dist = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++){ let q = [i]; for (let k = 1; k <= b.length; k++) q[k] = Math.min(q[k - 1] + 1, r[k] + 1, r[k - 1] + (a[i - 1] !== b[k - 1])); r = q; } return r[b.length]; };
  return list.map(x => x.normalize('NFC')).map(x => [x, dist(nfd(word), nfd(x))]).filter(([x, n]) => n > 0 && n <= 2).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
}
// 등록할 말들: 두 글자 용어는 이름 끝 글자와 조사를 가릴 수 없어 둘 다 기억한다 (신증이 → 신증이, 신증)
function learn(w){ const m = w.match(/^(.{2})(은|는|이|가|을|를|의|에|과|와|로|으로|도|에서|까지|부터)$/); return m && josaOk(m[1], m[2]) ? [w, m[1]] : [stem(w)]; }
return {run, nearest, stem, learn};
})();
if (typeof module !== 'undefined') module.exports = Checker;
