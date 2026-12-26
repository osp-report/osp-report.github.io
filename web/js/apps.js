/**
 * 앱 목록 (화면 쪽). stats: true인 앱만 분석을 불러온다 (서버 worker/src/apps.ts에도 같은 id가 있어야 해요).
 *
 * 앱 기록은 오늘도 당구와 같은 모양을 쓴다:
 *   counts:  [{ day, ev, plat, ver, mode, game, k, n }]   날짜별 이벤트 횟수
 *   devices: [{ day, plat, ver, n }]                      날짜별 기기 수
 * 모든 앱에 공통으로 open(실행), game_start(시작), game_end(끝) 이벤트를 쓰면 기본 화면이 그대로 나온다.
 * 앱마다 따로 보고 싶은 건 sections에 카드로 넣는다. 없는 이벤트는 "모든 이벤트" 표에서 볼 수 있다.
 * iOS·안드로이드·웹 말고 더 있는 플랫폼은 platforms: [[plat 값, 화면 이름]]에 적으면 플랫폼 선택에 덧붙는다.
 */
(function () {
  const DANGGU_GAME = { '4': '4구', '3': '3구', '8': '포켓볼' };
  const DANGGU_MODE = { solo: '혼자', duo: '같이', online: '온라인' };
  const HAEDAM_SPOT = ['마을 앞바다', '갯바위 섬', '안개 만', '먼바다', '산호 바다', '난파선 해역'];
  // 4S 챌린지: 방식(mode)별로 세기
  const FOUR_S = {
    R: [],
    count: (R, ev, mode, day) => R.reduce((n, c) => n + (c.ev === ev && c.mode === mode && (day == null || c.day === day) ? c.n : 0), 0),
  };

  window.REPORT_APPS = [
    {
      id: 'danggu', name: '오늘도 당구', icon: '🎱', stats: true,
      platforms: [['pogl', '포글']], // pogl.com에 올린 웹 빌드
      labels: { start: '시작한 판', end: '끝낸 판', perOpen: '실행당 끝낸 판' },
      // 방식 거르기: 실행·광고 준비처럼 방식과 상관없는 기록은 항상 넣는다
      filters: [{ id: 'mode', all: '모든 방식', options: [['solo', '혼자하기'], ['duo', '같이하기'], ['online', '온라인']],
        match: (c, v) => c.mode === v || c.ev === 'open' || c.ev.startsWith('ad_') || c.ev.endsWith('_load') }],
      tiles: (R, h) => {
        const interShown = h.sum(R, 'inter_check', 'shown') - h.sum(R, 'inter_fail');
        return [[h.fmt(Math.max(0, interShown)), '전면 광고 띄움'], [h.fmt(h.sum(R, 'reward_done')), '보상형 끝까지 봄']];
      },
      daily: [['전면 띄움', (by, d) => by('inter_check', d, 'shown')], ['안내선+', (by, d) => by('item_use', d)], ['보상형 봄', (by, d) => by('reward_done', d)]],
      sections: [
        { title: '한 번 켜서 몇 판까지 하나', sub: '실행 대비',
          note: '진하게 칠한 칸이 지금 전면 광고 조건(5판)이에요.',
          render: (R, h) => h.bars(Array.from({ length: 10 }, (_, i) => ({ label: i === 9 ? '10판 이상' : `${i + 1}판 이상`, n: h.sum(R, 'session_game', String(i + 1)), cls: i === 4 ? 'hi' : '' })), h.sum(R, 'open')) },
        { title: '전면 광고', sub: '경기 끝날 때 판단',
          note: '판수 부족 = 앞 광고 뒤 5판 안 됨 · 30분 안 됨 = 시간 간격 · 준비 안 됨 = 광고를 못 불러옴',
          render: (R, h) => h.bars([
            { label: '띄움', n: h.sum(R, 'inter_check', 'shown'), cls: 'good' },
            { label: '판수 부족', n: h.sum(R, 'inter_check', 'few_games') },
            { label: '30분 안 됨', n: h.sum(R, 'inter_check', 'gap') },
            { label: '준비 안 됨', n: h.sum(R, 'inter_check', 'not_loaded') + h.sum(R, 'inter_check', 'not_ready'), cls: 'bad' },
            { label: '띄우다 실패', n: h.sum(R, 'inter_fail'), cls: 'bad' },
            { label: '불러오기 성공', n: h.sum(R, 'inter_load', 'ok') },
            { label: '불러오기 실패', n: h.sum(R, 'inter_load', 'fail'), cls: 'bad' },
          ], h.sum(R, 'inter_check')) },
        { title: '안내선+', sub: '한 판에 몇 번 썼나 (앱·포글)',
          note: '앱은 3번을 다 쓰면 광고를 보고 1번 더(4번). 포글은 3번까지이고 광고 충전이 없어요. 끝낸 판을 사람마다 세요(같이하기는 2).',
          render: (R, h) => {
            const total = h.sum(R, 'item_game'), full = h.sum(R, 'item_game', '3') + h.sum(R, 'item_game', '4');
            const row = (label, v) => `<tr><td>${label}</td><td style="text-align:right"><b>${v}</b></td></tr>`;
            return h.bars([0, 1, 2, 3, 4].map(k => ({ label: k === 4 ? '4번 (광고 충전)' : `${k}번`, n: h.sum(R, 'item_game', String(k)), cls: k >= 3 ? 'hi' : '' })), total)
              + `<div class="tw" style="margin-top:8px"><table>${row('3번을 다 쓴 판', total ? `${h.fmt(full)} / ${h.fmt(total)} (${h.pct(full, total)})` : '–')}${row('다 쓴 뒤 더 누름 (포글)', h.fmt(h.sum(R, 'item_more')))}</table></div>`;
          } },
        { title: '보상형 광고', sub: '버튼부터 보상까지',
          render: (R, h) => h.bars([
            { label: '버튼 보임', n: h.sum(R, 'reward_offer') },
            { label: '누름', n: h.sum(R, 'reward_click') },
            { label: '준비 안 됨', n: h.sum(R, 'reward_notready'), cls: 'bad' },
            { label: '끝까지 봄', n: h.sum(R, 'reward_done'), cls: 'good' },
            { label: '중간에 닫음', n: h.sum(R, 'reward_skip', 'close') },
            { label: '보여 주기 실패', n: h.sum(R, 'reward_skip', 'fail'), cls: 'bad' },
            { label: '불러오기 실패', n: h.sum(R, 'reward_load', 'fail'), cls: 'bad' },
          ], h.sum(R, 'reward_offer')) },
        { title: '판당 걸린 시간',
          render: (R, h) => h.bars([['lt3', '3분 미만'], ['3-5', '3~5분'], ['5-10', '5~10분'], ['10-20', '10~20분'], ['20+', '20분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'game_end', k) })), h.sum(R, 'game_end')) },
        { title: '종목·방식별 끝낸 판',
          render: (R, h) => {
            const kinds = {};
            for (const c of R) if (c.ev === 'game_end') { const k = `${DANGGU_GAME[c.game] || c.game || '?'} · ${DANGGU_MODE[c.mode] || c.mode || '?'}`; kinds[k] = (kinds[k] || 0) + c.n; }
            return h.bars(Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n })), h.sum(R, 'game_end'));
          } },
      ],
    },
    {
      id: 'crane', name: '천 마리 학', icon: '🕊️', stats: true,
      labels: { start: '접기 시작', end: '학 완성', perOpen: '실행당 완성' },
      filters: [{ id: 'mode', all: '모든 접기', options: [['guided', '안내 모드'], ['fast', '빠른 접기']],
        match: (c, v) => c.mode === v || !['game_start', 'game_end', 'fold_quit', 'fold_help', 'spin'].includes(c.ev) }],
      tiles: (R, h) => {
        const s = h.sum(R, 'game_start'), q = h.sum(R, 'fold_quit');
        return [[h.fmt(h.sum(R, 'reward_done')), '보상형 끝까지 봄'], [h.fmt(h.sum(R, 'streak_saved')), '광고로 연속 이어감'], [s ? h.pct(q, s) : '–', '접다가 그만둠'], [h.fmt(h.sum(R, 'wish_done')), '천 마리 완성']];
      },
      daily: [['보상형 봄', (by, d) => by('reward_done', d)], ['색종이 받음', (by, d) => by('paper_grant', d)], ['그만둠', (by, d) => by('fold_quit', d)]],
      sections: [
        { title: '다시 오는 비율', sub: '처음 켠 날별',
          note: '그날 처음 기록된 기기가 1일·7일·30일 뒤에 다시 켰는지. 기록을 넣은 첫날은 기존 사용자도 섞여 있어요.',
          render: (R, h, data) => {
            const rows = (data && data.retention) || [];
            if (!rows.length) return '<p class="note">아직 기록이 없어요.</p>';
            const p = (a, n) => n ? `${Math.round(a / n * 100)}%` : '–';
            return `<div class="tw"><table><tr><th>처음 켠 날</th><th>기기</th><th>1일 뒤</th><th>7일 뒤</th><th>30일 뒤</th></tr>${rows.slice().reverse().map(r => `<tr><td>${r.day.slice(5)}</td><td>${h.fmt(r.n)}</td><td>${p(r.d1, r.n)}</td><td>${p(r.d7, r.n)}</td><td>${p(r.d30, r.n)}</td></tr>`).join('')}</table></div>`;
          } },
        { title: '보상형 광고 · 색종이 +5', sub: '버튼부터 보상까지', note: '버튼 보임은 기기마다 하루 한 번만 세요. 1.1.0 전 버전은 용도 구분 없이 여기에 들어가요.',
          render: (R, h) => { const m = ev => R.filter(c => c.ev === ev && c.mode !== 'streak'); return h.bars([
            { label: '버튼 보임', n: h.sum(R, 'reward_offer') },
            { label: '누름', n: h.sum(m('reward_click'), 'reward_click') },
            { label: '준비 안 됨', n: h.sum(m('reward_notready'), 'reward_notready'), cls: 'bad' },
            { label: '끝까지 봄', n: h.sum(m('reward_done'), 'reward_done'), cls: 'good' },
            { label: '중간에 닫음', n: h.sum(m('reward_skip'), 'reward_skip') },
          ], h.sum(R, 'reward_offer')); } },
        { title: '연속 출석', sub: '1.1.0부터', note: '하루만 빠졌을 때 광고로 이어가기 카드가 떠요 (기기마다 하루 한 번 셈).',
          render: (R, h) => { const m = ev => R.filter(c => c.ev === ev && c.mode === 'streak'); return h.bars([
            { label: '이어가기 카드 보임', n: h.sum(R, 'streak_offer') },
            { label: '광고 누름', n: h.sum(m('reward_click'), 'reward_click') },
            { label: '광고 끝까지 → 이어감', n: h.sum(R, 'streak_saved'), cls: 'good' },
            { label: '괜찮아요', n: h.sum(R, 'streak_skip') },
            { label: '기록 끊김 (2일 이상)', n: h.sum(R, 'streak_reset'), cls: 'bad' },
            { label: '7일 무늬 종이 받음', n: h.sum(R.filter(c => c.mode === 'pattern'), 'streak_gift') },
            { label: '금박 종이 받음', n: h.sum(R.filter(c => c.mode === 'foil'), 'streak_gift'), cls: 'good' },
            { label: '출석 달력 열기', n: h.sum(R, 'calendar_open') },
            { label: '통 기울이기 써 봄', n: h.sum(R, 'tilt') },
          ]); } },
        { title: '켰을 때 남은 색종이', sub: '실행 대비', note: '많이 쌓여 있으면 광고로 더 받을 이유가 적어요.',
          render: (R, h) => h.bars([['0', '0장'], ['1-5', '1~5장'], ['6-10', '6~10장'], ['11-20', '11~20장'], ['21+', '21장 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'stock', k) })), h.sum(R, 'stock')) },
        { title: '접다가 그만둔 단계', sub: '끝낸 단계 수', note: '안내 모드는 11단계, 빠른 접기는 묶어서 7번 끌어요. 숫자는 그만두기 전에 끝낸 단계(0~10).',
          render: (R, h) => h.bars(Array.from({ length: 11 }, (_, i) => ({ label: `${i}단계`, n: h.sum(R, 'fold_quit', String(i)) })), h.sum(R, 'fold_quit')) },
        { title: '학 하나 접는 데 걸린 시간',
          render: (R, h) => h.bars([['lt30s', '30초 미만'], ['30-60s', '30초~1분'], ['1-2m', '1~2분'], ['2-5m', '2~5분'], ['5m+', '5분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'game_end', k) })), h.sum(R, 'game_end')) },
        { title: '한 번에 접은 학', sub: '화면을 벗어날 때까지', note: '오늘 받은 5장을 한 번에 다 접는지 보기.',
          render: (R, h) => h.bars(Array.from({ length: 11 }, (_, i) => ({ label: i === 10 ? '10마리 이상' : `${i}마리`, n: h.sum(R, 'session', String(i)), cls: i === 0 ? 'bad' : '' })), h.sum(R, 'session')) },
        { title: '몇 번째 학을 접나', sub: '접기 시작 기준', note: '처음 3마리는 안내 모드예요.',
          render: (R, h) => h.bars([['1', '1번째'], ['2', '2번째'], ['3', '3번째'], ['4-10', '4~10'], ['11-30', '11~30'], ['31-100', '31~100'], ['101-300', '101~300'], ['301+', '301 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'game_start', k) })), h.sum(R, 'game_start')) },
        { title: '기타 행동',
          render: (R, h) => h.bars([
            { label: '소원 적기 (처음)', n: h.sum(R, 'wish_set', 'first') },
            { label: '소원 적기 (새 소원)', n: h.sum(R, 'wish_set', 'again') },
            { label: '완성한 학 돌려 봄', n: h.sum(R, 'spin') },
            { label: '빠른 접기에서 안내 켬', n: h.sum(R, 'fold_help') },
            { label: '소원 보관함 열기', n: h.sum(R, 'archive_open') },
          ]) },
        { title: '기기 상태', sub: '하루 한 번',
          note: '추적 허용·알림은 iOS만. 추적 허용이 많을수록 광고 단가가 높아요.',
          render: (R, h) => h.bars([
            { label: '추적 허용', n: h.sum(R, 'st_att', 'authorized'), cls: 'good' },
            { label: '추적 거부', n: h.sum(R, 'st_att', 'denied') },
            { label: '알림 켬', n: h.sum(R, 'st_notif', 'on'), cls: 'good' },
            { label: '알림 끔', n: h.sum(R, 'st_notif', 'off') },
            { label: '위젯 없음', n: h.sum(R, 'st_widget', '0') },
            { label: '위젯 있음', n: h.sum(R, 'st_widget', '1') + h.sum(R, 'st_widget', '2') + h.sum(R, 'st_widget', '3+'), cls: 'good' },
            { label: '다크 모드', n: h.sum(R, 'st_theme', 'dark') },
          ]) },
      ],
    },
    {
      // 한지붕 메모: 앱이 따로 보내는 기록 없이 서버에 있는 날짜로 센다 (onehouse 저장소 server/src/routes/stats.ts)
      // 실행(open) = 그날 쓴 기기 수 (기기당 하루 1번). plat: ios·android(알림 허용한 기기) / app(모름) / web
      id: 'memo', name: '한지붕 메모', icon: '📝', stats: true,
      labels: { start: '새 메모', end: '메모 고침', perOpen: '사용자당 고침' },
      tiles: (R, h) => [[h.fmt(h.sum(R, 'nb_new')), '새 메모집'], [h.fmt(h.sum(R, 'user_new')), '새 사용자'], [h.fmt(h.sum(R, 'join_ok')), '참여 승인']],
      daily: [['새 메모집', (by, d) => by('nb_new', d)], ['새 사용자', (by, d) => by('user_new', d)], ['참여 요청', (by, d) => by('join_req', d)]],
      sections: [
        { title: '지금 숫자', sub: '전체 누적',
          note: '사용자 = 메모집에 들어가 있는 기기(앱·웹 브라우저 각각). 최근 7일·30일 사용자는 기록을 넣은 날부터 셉니다.',
          render: (R, h, data) => {
            const t = (data && data.totals) || null;
            if (!t) return '<div class="empty">백업 기록에는 지금 숫자가 없어요</div>';
            const rows = [['메모집', t.notebooks], ['사용자', t.users], ['멤버 (메모집별)', t.members], ['참여 대기', t.pending], ['메모', t.memos], ['그중 체크리스트', t.checklists], ['체크 항목', t.items], ['손글씨 선', t.strokes], ['휴지통', t.trashed], ['최근 7일 사용자', t.active7], ['최근 30일 사용자', t.active30], ['그중 웹 (30일)', t.web30]];
            return `<div class="tw"><table>${rows.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right"><b>${h.fmt(v || 0)}</b></td></tr>`).join('')}</table></div><p class="note">${t.active_since ? `사용자 기록 시작 ${t.active_since} · ` : ''}${t.at ? `${new Date(t.at).toLocaleString('ko-KR')} 기준` : ''}</p>`;
          } },
        { title: '메모집 인원', sub: '승인된 멤버 수', note: '2명 이상이면 실제로 같이 쓰는 메모집이에요.',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.by_members) || {};
            const items = [['1', '혼자'], ['2', '2명'], ['3', '3명'], ['4', '4명'], ['5+', '5명 이상']].map(([k, label]) => ({ label, n: m[k] || 0, cls: k === '1' ? '' : 'good' }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '메모집별 메모 수', sub: '휴지통 제외',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.by_memos) || {};
            const items = [['0', '0개', 'bad'], ['1-5', '1~5개'], ['6-20', '6~20개'], ['21-50', '21~50개'], ['51+', '51개 이상', 'good']].map(([k, label, cls]) => ({ label, n: m[k] || 0, cls }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '한 사람이 쓰는 메모집 수',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.notebooks_per_user) || {};
            const items = [['1', '1개'], ['2', '2개'], ['3', '3개'], ['4+', '4개 이상']].map(([k, label]) => ({ label, n: m[k] || 0 }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '어디서 쓰나', sub: '날짜별 쓴 기기 합',
          note: '앱은 알림을 허용한 기기만 iOS·안드로이드로 나뉘고, 나머지는 "앱(모름)"이에요.',
          render: (R, h, data) => {
            const all = ((data && data.counts) || []).filter(c => c.ev === 'open' && R.some(r => r.day === c.day));
            const by = p => all.filter(c => c.plat === p).reduce((s, c) => s + c.n, 0);
            const items = [['ios', 'iOS'], ['android', '안드로이드'], ['app', '앱(모름)'], ['web', '웹']].map(([p, label]) => ({ label, n: by(p) }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '새 메모 종류',
          render: (R, h) => h.bars([{ label: '글 메모', n: h.sum(R, 'game_start', 'text') }, { label: '체크리스트', n: h.sum(R, 'game_start', 'checklist') }], h.sum(R, 'game_start')) },
        { title: '같이 쓰기와 그 밖의 행동',
          render: (R, h) => h.bars([
            { label: '새 메모집', n: h.sum(R, 'nb_new') },
            { label: '참여 요청', n: h.sum(R, 'join_req') },
            { label: '참여 승인', n: h.sum(R, 'join_ok'), cls: 'good' },
            { label: '체크 항목 추가', n: h.sum(R, 'item_new') },
            { label: '손글씨 선', n: h.sum(R, 'stroke') },
            { label: '휴지통으로', n: h.sum(R, 'memo_del') },
          ]) },
      ],
    },
    {
      // 한지붕 가계부: 메모처럼 서버에 있는 날짜로 센다 (onehouse 저장소 server/src/routes/stats.ts budgetStats). 금액·메모·이름은 오지 않는다.
      id: 'budget', name: '한지붕 가계부', icon: '🏠', stats: true,
      events: { start: 'txn_new', end: 'txn_del' },
      labels: { start: '새 내역', end: '지운 내역', perOpen: '쓴 기기당 지운 내역' },
      tiles: (R, h) => [[h.fmt(h.sum(R, 'lg_new')), '새 가계부'], [h.fmt(h.sum(R, 'user_new')), '새 사용자'], [h.fmt(h.sum(R, 'join_ok')), '참여 승인'], [h.fmt(h.sum(R, 'pc_login')), 'PC 로그인']],
      daily: [['새 가계부', (by, d) => by('lg_new', d)], ['새 사용자', (by, d) => by('user_new', d)], ['자동 기록', (by, d) => by('txn_new', d, 'auto')], ['PC 로그인', (by, d) => by('pc_login', d)]],
      sections: [
        { title: '지금 숫자', sub: '전체 누적',
          note: '사용자 = 가계부에 들어가 있는 기기(앱·웹 브라우저 각각). 최근 7일·30일 사용자는 기록을 넣은 날부터 셉니다.',
          render: (R, h, data) => {
            const t = (data && data.totals) || null;
            if (!t) return '<div class="empty">백업 기록에는 지금 숫자가 없어요</div>';
            const rows = [['가계부', t.ledgers], ['사용자', t.users], ['멤버 (가계부별)', t.members], ['참여 대기', t.pending], ['내역', t.txns], ['이번 달 내역', t.txns_month], ['고정 지출·수입', t.rules_fixed], ['할부', t.rules_installment], ['알림 켠 사용자', t.push_users], ['가족 내역 알림 켬', t.record_alerts_on], ['로그인된 PC', t.pc_logins], ['최근 7일 사용자', t.active7], ['최근 30일 사용자', t.active30], ['그중 웹 (30일)', t.web30]];
            return `<div class="tw"><table>${rows.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right"><b>${h.fmt(v || 0)}</b></td></tr>`).join('')}</table></div><p class="note">${t.active_since ? `사용자 기록 시작 ${t.active_since} · ` : ''}${t.at ? `${new Date(t.at).toLocaleString('ko-KR')} 기준` : ''}</p>`;
          } },
        { title: '가계부 인원', sub: '승인된 멤버 수', note: '2명 이상이면 실제로 같이 쓰는 가계부예요.',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.by_members) || {};
            const items = [['1', '혼자'], ['2', '2명'], ['3', '3명'], ['4', '4명'], ['5+', '5명 이상']].map(([k, label]) => ({ label, n: m[k] || 0, cls: k === '1' ? '' : 'good' }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '이번 달 내역 수', sub: '가계부별',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.by_txns_month) || {};
            const items = [['0', '0건', 'bad'], ['1-10', '1~10건'], ['11-30', '11~30건'], ['31-100', '31~100건'], ['101+', '101건 이상', 'good']].map(([k, label, cls]) => ({ label, n: m[k] || 0, cls }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '한 사람이 쓰는 가계부 수',
          render: (R, h, data) => {
            const m = (data && data.totals && data.totals.ledgers_per_user) || {};
            const items = [['1', '1개'], ['2', '2개'], ['3', '3개'], ['4+', '4개 이상']].map(([k, label]) => ({ label, n: m[k] || 0 }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '어디서 쓰나', sub: '날짜별 쓴 기기 합',
          note: '앱은 알림을 허용한 기기만 iOS·안드로이드로 나뉘고, 나머지는 "앱(모름)"이에요.',
          render: (R, h, data) => {
            const all = ((data && data.counts) || []).filter(c => c.ev === 'open' && R.some(r => r.day === c.day));
            const by = p => all.filter(c => c.plat === p).reduce((s, c) => s + c.n, 0);
            const items = [['ios', 'iOS'], ['android', '안드로이드'], ['app', '앱(모름)'], ['web', '웹']].map(([p, label]) => ({ label, n: by(p) }));
            return h.bars(items, items.reduce((s, i) => s + i.n, 0));
          } },
        { title: '새 내역 종류',
          render: (R, h) => h.bars([
            { label: '지출', n: h.sum(R, 'txn_new', 'expense') },
            { label: '수입', n: h.sum(R, 'txn_new', 'income') },
            { label: '자동 (고정·할부)', n: h.sum(R, 'txn_new', 'auto'), cls: 'good' },
          ], h.sum(R, 'txn_new')) },
        { title: '같이 쓰기와 그 밖의 행동',
          render: (R, h) => h.bars([
            { label: '새 가계부', n: h.sum(R, 'lg_new') },
            { label: '참여 요청', n: h.sum(R, 'join_req') },
            { label: '참여 승인', n: h.sum(R, 'join_ok'), cls: 'good' },
            { label: '고정 지출·수입 등록', n: h.sum(R, 'rule_new', 'fixed') },
            { label: '할부 등록', n: h.sum(R, 'rule_new', 'installment') },
            { label: 'PC 로그인 (QR)', n: h.sum(R, 'pc_login', 'qr') },
            { label: 'PC 로그인 (번호)', n: h.sum(R, 'pc_login', 'code') },
            { label: '내역 지움', n: h.sum(R, 'txn_del') },
          ]) },
      ],
    },
    // 분석을 넣으면 stats: true로 바꾸고 서버(worker/src/apps.ts, wrangler.toml)에도 추가해요.
    {
      // 오늘도 야추: 서버 events 테이블(90일)을 날짜별 횟수로 줄여서 준다 (yahchoo.github.io 저장소 worker/src/stats.ts)
      // mode: solo(혼자)·match(같이) · game: 혼자는 basic/item, 같이는 1v1·1v1v1·2v2 (+item = 아이템전)
      id: 'yahchoo', name: '오늘도 야추', icon: '🎲', stats: true,
      platforms: [['pogl', '포글']], // pogl.com에 올린 웹 빌드
      labels: { start: '시작한 판', end: '끝낸 판', perOpen: '실행당 끝낸 판' },
      filters: [
        { id: 'mode', all: '모든 방식', options: [['solo', '혼자 하기'], ['match', '같이 하기']],
          match: (c, v) => c.mode === v || !['game_start', 'game_end', 'solo_score', 'solo_abandon', 'item_use', 'item_buy', 'room_create', 'room_join', 'watch', 'match_leave', 'match_drop', 'match_rematch', 'cheer', 'jeer', 'solo_offline'].includes(c.ev) },
        { id: 'items', all: '기본전·아이템전', options: [['basic', '기본전'], ['item', '아이템전']],
          match: (c, v) => !c.game || (v === 'item' ? /item/.test(c.game) : !/item/.test(c.game)) },
      ],
      tiles: (R, h) => {
        const n = (f) => R.reduce((a, c) => a + (f(c) ? c.n : 0), 0);
        const soloS = n(c => c.ev === 'game_start' && c.mode === 'solo'), soloQ = h.sum(R, 'solo_abandon');
        return [
          [soloS ? h.pct(soloQ, soloS) : '–', '혼자 하기 중도 포기'],
          [h.fmt(n(c => c.ev === 'game_start' && c.mode === 'match')), '같이 하기 판'],
          [h.fmt(h.sum(R, 'attend')), '출석 받음'],
          [h.fmt(h.sum(R, 'client_error') + h.sum(R, 'server_error')), '오류'],
        ];
      },
      daily: [
        ['혼자 끝', (by, d) => by('game_end', d)],
        ['포기', (by, d) => by('solo_abandon', d)],
        ['출석', (by, d) => by('attend', d)],
        ['패스 구매', (by, d) => by('pass_sale', d)],
      ],
      sections: [
        { title: '다시 오는 비율', sub: '처음 켠 날별',
          note: '그날 처음 기록된 기기가 1일·7일·30일 뒤에 다시 켰는지. 기록은 2026-12-18부터라 첫날은 기존 사용자도 섞여 있어요.',
          render: (R, h, data) => {
            const rows = (data && data.retention) || [];
            if (!rows.length) return '<p class="note">아직 기록이 없어요.</p>';
            const p = (a, n) => n ? `${Math.round(a / n * 100)}%` : '–';
            return `<div class="tw"><table><tr><th>처음 켠 날</th><th>기기</th><th>1일 뒤</th><th>7일 뒤</th><th>30일 뒤</th></tr>${rows.slice().reverse().map(r => `<tr><td>${r.day.slice(5)}</td><td>${h.fmt(r.n)}</td><td>${p(r.d1, r.n)}</td><td>${p(r.d7, r.n)}</td><td>${p(r.d30, r.n)}</td></tr>`).join('')}</table></div>`;
          } },
        { title: '혼자 하기', sub: '기본전 · 아이템전',
          note: '중도 포기 = 2일 동안 끝내지 않은 판 (매일 새벽 정리 때 셈).',
          render: (R, h) => {
            const n = (ev, g) => R.reduce((a, c) => a + (c.ev === ev && c.mode === 'solo' && c.game === g ? c.n : 0), 0);
            const all = n('game_start', 'basic') + n('game_start', 'item');
            return h.bars([
              { label: '기본전 시작', n: n('game_start', 'basic') },
              { label: '기본전 끝', n: n('game_end', 'basic'), cls: 'good' },
              { label: '기본전 포기', n: n('solo_abandon', 'basic'), cls: 'bad' },
              { label: '아이템전 시작', n: n('game_start', 'item') },
              { label: '아이템전 끝', n: n('game_end', 'item'), cls: 'good' },
              { label: '아이템전 포기', n: n('solo_abandon', 'item'), cls: 'bad' },
              { label: '오프라인으로 함', n: h.sum(R, 'solo_offline') },
              { label: '랭킹 등록', n: h.sum(R, 'rank_submit') },
            ], all);
          } },
        { title: '혼자 하기 점수', sub: '끝낸 판',
          render: (R, h) => h.bars([['lt100', '100점 미만'], ['100-149', '100~149'], ['150-199', '150~199'], ['200-249', '200~249'], ['250+', '250점 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'solo_score', k), cls: k === '250+' ? 'good' : '' })), h.sum(R, 'solo_score')) },
        { title: '포기한 판은 몇 칸까지 채웠나', sub: '혼자 하기 중도 포기 · 같이 하기 앱 닫음',
          note: '0칸이 많으면 시작만 하고 바로 나간 것. 같이 하기는 게임 중에 앱을 닫거나 연결이 끊긴 순간 기준이에요.',
          render: (R, h) => {
            const by = (ev, k) => R.reduce((a, c) => a + (c.ev === ev && c.k === k ? c.n : 0), 0);
            return h.bars([['0', '0칸'], ['1-3', '1~3칸'], ['4-7', '4~7칸'], ['8-11', '8~11칸']].flatMap(([k, label]) => [
              { label: `혼자 ${label}`, n: by('solo_abandon', k) },
              { label: `같이 ${label}`, n: by('match_drop', k) },
            ]));
          } },
        { title: '판당 걸린 시간', sub: '혼자 하기',
          render: (R, h) => {
            const by = (k) => R.reduce((a, c) => a + (c.ev === 'game_end' && c.mode === 'solo' && c.k === k ? c.n : 0), 0);
            return h.bars([['lt3', '3분 미만'], ['3-5', '3~5분'], ['5-10', '5~10분'], ['10-20', '10~20분'], ['20+', '20분 이상']].map(([k, label]) => ({ label, n: by(k) })), 0);
          } },
        { title: '같이 하기 흐름', sub: '방을 만들고 끝까지',
          note: '시작·끝은 판마다 한 번. 나가기 버튼·앱 닫음은 사람마다 세요. 못 끝내고 닫힘 = 다들 나가서 방이 정리됨.',
          render: (R, h) => {
            const end = (k) => R.reduce((a, c) => a + (c.ev === 'game_end' && c.mode === 'match' && c.k === k ? c.n : 0), 0);
            const start = R.reduce((a, c) => a + (c.ev === 'game_start' && c.mode === 'match' ? c.n : 0), 0);
            const ended = R.reduce((a, c) => a + (c.ev === 'game_end' && c.mode === 'match' && c.k !== 'idle' ? c.n : 0), 0);
            return h.bars([
              { label: '방 만들기', n: h.sum(R, 'room_create') },
              { label: '참가', n: h.sum(R, 'room_join') },
              { label: '시작', n: start },
              { label: '끝까지 함', n: ended, cls: 'good' },
              { label: '못 끝내고 닫힘', n: end('idle'), cls: 'bad' },
              { label: '게임 중 나가기 버튼', n: h.sum(R, 'match_leave', 'playing') },
              { label: '게임 중 앱 닫음·끊김', n: h.sum(R, 'match_drop'), cls: 'bad' },
              { label: '다시 하기', n: h.sum(R, 'match_rematch') },
            ]);
          } },
        { title: '같이 하기 방식', sub: '시작한 판',
          render: (R, h) => {
            const kinds = {};
            for (const c of R) if (c.ev === 'game_start' && c.mode === 'match') { const k = (c.game || '?').replace('1v1v1', '1:1:1').replace('1v1', '1:1').replace('2v2', '2:2').replace('+item', ' 아이템전'); kinds[k] = (kinds[k] || 0) + c.n; }
            return h.bars(Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n })), 0);
          } },
        { title: '초대', sub: '초대 버튼과 초대 링크',
          render: (R, h) => h.bars([
            { label: '공유 시트로 보냄', n: h.sum(R, 'invite', 'share') },
            { label: '링크 복사', n: h.sum(R, 'invite', 'copy') },
            { label: '공유 취소', n: h.sum(R, 'invite', 'cancel') },
            { label: '초대 링크로 실행', n: R.reduce((a, c) => a + (c.ev === 'open' && c.mode === 'invite' ? c.n : 0), 0), cls: 'good' },
          ]) },
        { title: '아이템', sub: '쓴 횟수 · 포인트로 산 횟수',
          render: (R, h) => {
            const names = { reroll: '한 번 더', erase: '칸 지우기', flip: '뒤집기', attack: '공격' };
            return h.bars(Object.entries(names).flatMap(([k, label]) => [
              { label: `${label} 씀`, n: h.sum(R, 'item_use', k) },
              { label: `${label} 삼`, n: h.sum(R, 'item_buy', k), cls: 'hi' },
            ]));
          } },
        { title: '관전', render: (R, h) => h.bars([
            { label: '관전 입장', n: h.sum(R, 'watch') },
            { label: '응원', n: h.sum(R, 'cheer'), cls: 'good' },
            { label: '뿅망치', n: h.sum(R, 'jeer', 'hammer') },
            { label: '바나나', n: h.sum(R, 'jeer', 'banana') },
          ]) },
        { title: '포인트·계정', render: (R, h) => h.bars([
            { label: '새로 가입', n: R.reduce((a, c) => a + (c.ev === 'login' && c.mode === 'new' ? c.n : 0), 0), cls: 'good' },
            { label: '다시 로그인', n: R.reduce((a, c) => a + (c.ev === 'login' && c.mode === 'again' ? c.n : 0), 0) },
            { label: '로그인 실패', n: h.sum(R, 'login_fail'), cls: 'bad' },
            { label: '출석 받음', n: h.sum(R, 'attend', 'day') + h.sum(R, 'attend', 'week') },
            { label: '7일 연속 보너스', n: h.sum(R, 'attend', 'week'), cls: 'good' },
            { label: '광고 보고 2배', n: h.sum(R, 'ad_reward', 'watched') },
            { label: '광고 중간에 닫음', n: h.sum(R, 'ad_reward', 'skipped') },
            { label: '아바타 상점 구매', n: h.sum(R, 'shop_buy') },
            { label: '닉네임 바꿈 (유료)', n: h.sum(R, 'nickname', 'paid') },
            { label: '계정 삭제', n: h.sum(R, 'account_delete'), cls: 'bad' },
          ]) },
        { title: '포인트 2배 (포글)', sub: '하루 1번 무료 · 2배 패스',
          note: '포글에서는 광고 대신 하루 1번 무료로 2배를 받고, 패스를 사면 하루 5번까지 자동으로 받아요. 만든 사람의 테스트는 빼고 세요.',
          render: (R, h) => {
            const by = (ev, m) => R.reduce((a, c) => a + (c.ev === ev && c.mode === m ? c.n : 0), 0);
            const real = (ev) => h.sum(R, ev) - by(ev, 'test');
            return h.bars([
              { label: '무료 2배 받음', n: real('double_free') },
              { label: '패스 버튼 보임 (결과 화면)', n: by('pass_offer', 'result') },
              { label: '패스 버튼 보임 (아바타)', n: by('pass_offer', 'closet') },
              { label: '사려다 취소·실패', n: h.sum(R, 'pass_buy', 'no'), cls: 'bad' },
              { label: '패스 구매', n: h.sum(R, 'pass_sale'), cls: 'good' },
              { label: '패스로 2배 받음', n: real('double_pass'), cls: 'good' },
            ]);
          } },
        { title: '2배 패스 구매자 (포글)', sub: '산 뒤에 얼마나 하나',
          note: '구매는 계정마다 한 번만 세요. 산 뒤에 끝낸 판만 구매자의 판이고, 10점이 안 되는 판은 빠져요. 사람 수는 날마다 세어 더한 값이에요. 실제 판매액은 포글 스튜디오에서 보세요.',
          render: (R, h) => {
            const n = (ev, k, m) => R.reduce((a, c) => a + (c.ev === ev && c.k === k && (!m || c.mode === m) ? c.n : 0), 0);
            const sales = h.sum(R, 'pass_sale');
            if (!sales && !h.sum(R, 'pass_play')) return '<div class="empty">아직 기록이 없어요</div>';
            const per = (k) => (n('pass_user', k) ? (n('pass_play', k) / n('pass_user', k)).toFixed(1) : '–');
            const row = (label, f) => `<tr><td>${label}</td><td><b>${f('pass')}</b></td><td>${f('none')}</td></tr>`;
            return `<div class="tw"><table><tr><th></th><th>구매자</th><th>안 산 사람</th></tr>${[
              row('한 사람이 하루에 끝낸 판', per),
              row('끝낸 판 (혼자)', (k) => h.fmt(n('pass_play', k, 'solo'))),
              row('끝낸 판 (같이)', (k) => h.fmt(n('pass_play', k, 'match'))),
              row('플레이한 사람 (날마다 더함)', (k) => h.fmt(n('pass_user', k))),
            ].join('')}</table></div><p class="note" style="margin-top:10px">사기 전까지 끝낸 판 (구매 ${h.fmt(sales)}번)</p>`
              + h.bars([['0', '0판'], ['1', '1판'], ['2-4', '2~4판'], ['5-19', '5~19판'], ['20+', '20판 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'pass_sale', k) })), sales);
          } },
        { title: '화면별 머문 시간', sub: '다른 화면으로 가거나 앱을 내릴 때',
          render: (R, h) => {
            const label = { home: '처음', online: '같이 하기', lobby: '대기실', game_solo: '혼자 게임', game_match: '같이 게임', game: '게임', ranking: '랭킹', closet: '아바타', stats: '내 기록' };
            const ks = [['lt10s', '10초↓'], ['10-30s', '10~30초'], ['30-60s', '30초~1분'], ['1-3m', '1~3분'], ['3-10m', '3~10분'], ['10m+', '10분↑']];
            const scr = [...new Set(R.filter(c => c.ev === 'stay').map(c => c.mode || '?'))];
            if (!scr.length) return '<div class="empty">아직 기록이 없어요</div>';
            const cell = (s, k) => R.reduce((a, c) => a + (c.ev === 'stay' && (c.mode || '?') === s && c.k === k ? c.n : 0), 0);
            return `<div class="tw"><table><tr><th>화면</th>${ks.map(([, l]) => `<th>${l}</th>`).join('')}</tr>${scr.map(s => `<tr><td>${label[s] || s}</td>${ks.map(([k]) => `<td>${h.fmt(cell(s, k))}</td>`).join('')}</tr>`).join('')}</table></div>`;
          } },
        { title: '오류와 연결', sub: '버전 거르기로 새 버전만 볼 수 있어요',
          render: (R, h) => h.bars([
            { label: '화면 오류', n: h.sum(R, 'client_error'), cls: 'bad' },
            { label: '서버 오류', n: h.sum(R, 'server_error'), cls: 'bad' },
            { label: '같이 하기 다시 연결', n: h.sum(R, 'ws_reconnect') },
            { label: '혼자 하기 오프라인', n: h.sum(R, 'solo_offline') },
          ]) },
      ],
    },
    {
      id: '4s', name: '4S 챌린지 - 숫자야구', icon: '⚾', stats: true,
      platforms: [['pogl', '포글']], // pogl.com에 올린 웹 빌드
      labels: { start: '시작한 판', end: '끝낸 판', perOpen: '실행당 끝낸 판' },
      // 방식 거르기: 실행처럼 방식과 상관없는 기록은 항상 넣는다
      filters: [{ id: 'mode', all: '모든 방식', options: [['solo', '혼자 하기'], ['versus', '친구와 대결']],
        match: (c, v) => c.mode === v || c.ev === 'open' }],
      // tiles가 먼저 불려서 지금 거른 기록(R)을 남겨 두면, 날짜별 표에서 방식별로 나눠 셀 수 있다.
      tiles: (R, h) => {
        FOUR_S.R = R;
        const solo = FOUR_S.count(R, 'game_start', 'solo'), vs = FOUR_S.count(R, 'game_start', 'versus');
        return [[h.pct(solo, solo + vs), '혼자 하기 비율'], [h.fmt(h.sum(R, 'watch')), '관전'], [h.fmt(h.sum(R, 'rank_submit')), '랭킹 등록']];
      },
      daily: [
        ['혼자 시작', (by, d) => FOUR_S.count(FOUR_S.R, 'game_start', 'solo', d)],
        ['대결 시작', (by, d) => FOUR_S.count(FOUR_S.R, 'game_start', 'versus', d)],
        ['관전', (by, d) => by('watch', d)],
      ],
      sections: [
        { title: '혼자 하기 · 친구와 대결', sub: '방식별',
          render: (R, h) => {
            const by = (ev, mode) => FOUR_S.count(R, ev, mode);
            const items = [
              { label: '혼자 하기 시작', n: by('game_start', 'solo') },
              { label: '혼자 하기 맞힘', n: by('game_end', 'solo'), cls: 'good' },
              { label: '대결 시작', n: by('game_start', 'versus') },
              { label: '대결 끝남', n: by('game_end', 'versus'), cls: 'good' },
            ];
            return h.bars(items, by('game_start', 'solo') + by('game_start', 'versus'));
          } },
        { title: '혼자 하기: 몇 번 만에 맞혔나', sub: '맞힌 판 기준',
          render: (R, h) => h.bars([['1', '4'], ['5', '6'], ['7', '8'], ['9', '10'], ['11', '15']].map(([a, b]) => ({
            label: b === '15' ? '11번 이상' : `${a}~${b}번`,
            n: Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => h.sum(R, 'solo_tries', String(Number(a) + i))).reduce((x, y) => x + y, 0),
          })), h.sum(R, 'solo_tries')) },
        { title: '대결 방 들어가기', sub: '방을 어떻게 열었나',
          render: (R, h) => h.bars([
            { label: '방 만들기', n: h.sum(R, 'versus_room', 'create') },
            { label: '코드로 입장', n: h.sum(R, 'versus_room', 'join') },
            { label: '초대 링크로 입장', n: h.sum(R, 'versus_room', 'link'), cls: 'good' },
            { label: '관전', n: h.sum(R, 'watch') },
          ], h.sum(R, 'versus_room') + h.sum(R, 'watch')) },
        { title: '대결 결과', sub: '끝까지 한 판 (두 사람 모두 기록)',
          render: (R, h) => h.bars([
            { label: '이김', n: h.sum(R, 'versus_result', 'win'), cls: 'good' },
            { label: '짐', n: h.sum(R, 'versus_result', 'lose') },
          ], h.sum(R, 'versus_result')) },
        { title: '한 번 켜서 몇 판까지 하나', sub: '실행 대비',
          render: (R, h) => h.bars(Array.from({ length: 10 }, (_, i) => ({ label: i === 9 ? '10판 이상' : `${i + 1}판 이상`, n: h.sum(R, 'session_game', String(i + 1)) })), h.sum(R, 'open')) },
        { title: '판당 걸린 시간',
          render: (R, h) => h.bars([['lt1', '1분 미만'], ['1-3', '1~3분'], ['3-5', '3~5분'], ['5-10', '5~10분'], ['10+', '10분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'game_end', k) })), h.sum(R, 'game_end')) },
        { title: '공유와 랭킹',
          render: (R, h) => {
            const by = (ev, mode) => FOUR_S.count(R, ev, mode);
            return h.bars([
              { label: '랭킹 등록', n: h.sum(R, 'rank_submit'), cls: 'good' },
              { label: '결과 공유', n: by('share', 'solo') },
              { label: '대결 초대', n: by('share', 'versus') },
            ], 0);
          } },
        { title: '겨울 눈 끄고 켜기', sub: '어디서 눌렀나',
          render: (R, h) => {
            const by = (mode, k) => R.filter(c => c.ev === 'snow' && c.mode === mode && c.k === k).reduce((a, c) => a + c.n, 0);
            return h.bars([
              { label: '홈 ❄ 끔', n: by('home', 'off') },
              { label: '홈 ❄ 켬', n: by('home', 'on') },
              { label: '게임 ❄ 끔', n: by('game', 'off') },
              { label: '게임 ❄ 켬', n: by('game', 'on') },
              { label: '설정에서 끔', n: by('settings', 'off') + by('settings', 'game_off') },
              { label: '설정에서 켬', n: by('settings', 'on') + by('settings', 'game_on') },
            ], 0);
          } },
      ],
    },
    {
      // 하루 한돈 (haru-handon 저장소 worker/, handon-api). 이벤트 목록은 그 저장소 worker/src/events.ts
      id: 'handon', name: '하루 한돈', icon: '🪙', stats: true,
      labels: { start: '금고 열기', end: '금 1돈 받음', perOpen: '실행당 받음' },
      tiles: (R, h) => {
        const m = (mode) => R.filter(c => c.ev === 'fortune' && c.mode === mode);
        return [[h.fmt(h.sum(R, 'reward_done')), '보상형 끝까지 봄'], [h.fmt(h.sum(m('daily'), 'fortune', 'new') + h.sum(m('bonus'), 'fortune', 'new')), '새 문구 모음'], [h.fmt(h.sum(R, 'label')), '라벨 받음'], [h.fmt(h.sum(R, 'dogam_open')), '도감 열기']];
      },
      daily: [['보상형 봄', (by, d) => by('reward_done', d)], ['공유', (by, d) => by('share_click', d)], ['다시 옴', (by, d) => by('comeback', d)]],
      sections: [
        { title: '다시 오는 비율', sub: '처음 켠 날별',
          note: '그날 처음 기록된 기기가 1일·7일·30일 뒤에 다시 켰는지. 기록을 넣은 첫날(1.1.0)은 기존 사용자도 섞여 있어요.',
          render: (R, h, data) => {
            const rows = (data && data.retention) || [];
            if (!rows.length) return '<p class="note">아직 기록이 없어요.</p>';
            const p = (a, n) => n ? `${Math.round(a / n * 100)}%` : '–';
            return `<div class="tw"><table><tr><th>처음 켠 날</th><th>기기</th><th>1일 뒤</th><th>7일 뒤</th><th>30일 뒤</th></tr>${rows.slice().reverse().map(r => `<tr><td>${r.day.slice(5)}</td><td>${h.fmt(r.n)}</td><td>${p(r.d1, r.n)}</td><td>${p(r.d7, r.n)}</td><td>${p(r.d30, r.n)}</td></tr>`).join('')}</table></div>`;
          } },
        { title: '어디서 들어왔나', sub: '실행 기준', note: '위젯·알림이 출석을 얼마나 끌어오는지.',
          render: (R, h) => h.bars([
            { label: '앱 아이콘', n: h.sum(R, 'open', 'icon') },
            { label: '위젯', n: h.sum(R, 'open', 'widget'), cls: 'good' },
            { label: '아침 알림', n: h.sum(R, 'open', 'notif'), cls: 'good' },
          ], h.sum(R, 'open')) },
        { title: '금고 문 누름', sub: '오늘 처음 / 이미 받은 날',
          note: '이미 받은 날에도 다시 여는지 보기 (골드바 구경).',
          render: (R, h) => h.bars([
            { label: '오늘 처음 (금 받음)', n: h.sum(R.filter(c => c.mode === 'new'), 'game_start'), cls: 'good' },
            { label: '이미 받은 날 또 열기', n: h.sum(R.filter(c => c.mode === 'again'), 'game_start') },
            { label: '금괴 넣기 (닫기)', n: h.sum(R, 'vault_close') },
            { label: '골드바 톡 침', n: h.sum(R, 'bar_tap') },
            { label: '골드바 뒷면 봄', n: h.sum(R, 'bar_flip') },
          ], h.sum(R, 'game_start')) },
        { title: '연속 출석', sub: '금 받은 날 기준',
          render: (R, h) => h.bars([['1', '1일'], ['2', '2일'], ['3-6', '3~6일'], ['7-13', '7~13일'], ['14-29', '14~29일'], ['30+', '30일 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'streak', k), cls: k === '1' ? '' : 'good' })), h.sum(R, 'streak')) },
        { title: '연속 보너스 · 표창', sub: '7일째 2돈 · 30일째 5돈',
          note: '표창은 가장 길었던 연속 기록이 7·30·100·500·1000일을 넘을 때 처음 한 번.',
          render: (R, h) => h.bars([
            { label: '보너스 2돈 (7의 배수 날)', n: h.sum(R, 'streak_bonus', '2'), cls: 'good' },
            { label: '보너스 5돈 (30의 배수 날)', n: h.sum(R, 'streak_bonus', '5'), cls: 'good' },
            { label: '은빛 표창 (7일)', n: h.sum(R, 'medal', '7') },
            { label: '금빛 표창 (30일)', n: h.sum(R, 'medal', '30') },
            { label: '빛나는 금빛 표창 (100일)', n: h.sum(R, 'medal', '100') },
            { label: '홍금빛 표창 (500일)', n: h.sum(R, 'medal', '500') },
            { label: '백금빛 표창 (1000일)', n: h.sum(R, 'medal', '1000') },
          ], h.sum(R, 'game_end')) },
        { title: '알림 시간', sub: '바꾼 횟수', render: (R, h) => {
            const ks = [...new Set(R.filter(c => c.ev === 'notif_time').map(c => c.k))].sort();
            if (!ks.length) return '<p class="note">아직 기록이 없어요.</p>';
            return h.bars(ks.map(k => ({ label: k === 'off' ? '알림 끔' : k, n: h.sum(R, 'notif_time', k), cls: k === 'off' ? 'bad' : '' })), h.sum(R, 'notif_time'));
          } },
        { title: '공유', sub: '오늘의 문구 카드', note: '보낸 곳은 iOS만 알 수 있어요.',
          render: (R, h) => h.bars([
            { label: '공유 누름 · 오늘 문구만', n: h.sum(R, 'share_click', 'daily') },
            { label: '공유 누름 · 하나 더까지', n: h.sum(R, 'share_click', 'both') },
            ...[['kakao', '카카오톡'], ['instagram', '인스타그램'], ['message', '메시지'], ['save', '사진 저장'], ['other', '기타']].map(([k, l]) => ({ label: `보냄 · ${l}`, n: h.sum(R, 'share_done', k), cls: 'good' })),
          ], h.sum(R, 'share_click')) },
        { title: '쉬었다 다시 옴', sub: '쉰 날 수', note: '연속이 끊긴 뒤 돌아온 사람. 연속 보호 같은 기능을 넣을지 판단할 때.',
          render: (R, h) => h.bars([['1', '하루'], ['2-6', '2~6일'], ['7-29', '7~29일'], ['30+', '30일 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'comeback', k) })), h.sum(R, 'game_end')) },
        { title: '모은 금', sub: '받은 직후 · 하루 상태',
          render: (R, h) => {
            const ks = [['0', '0돈'], ['1', '1돈 (첫날)'], ['1-9', '1~9돈'], ['2-9', '2~9돈'], ['10-29', '1냥~'], ['30-99', '3냥~'], ['100+', '10냥 이상']];
            return h.bars(ks.map(([k, label]) => ({ label: `${label} · 상태`, n: h.sum(R, 'st_don', k) })).filter(i => i.n) .concat(ks.map(([k, label]) => ({ label: `${label} · 받음`, n: h.sum(R, 'game_end', k) })).filter(i => i.n)), 0);
          } },
        { title: '냥 축하 · 금고 단계', render: (R, h) => h.bars([
            ...Array.from({ length: 10 }, (_, i) => ({ label: i === 9 ? '10냥 이상' : `${i + 1}냥 축하`, n: h.sum(R, 'nyang', i === 9 ? '10+' : String(i + 1)) })).filter(i => i.n),
            { label: '황동 금고로', n: h.sum(R, 'tier_up', '1'), cls: 'good' },
            { label: '금빛 금고로', n: h.sum(R, 'tier_up', '2'), cls: 'good' },
            { label: '황금 대금고로', n: h.sum(R, 'tier_up', '3'), cls: 'good' },
          ], 0) },
        { title: '보상형 광고 · 문구 하나 더', sub: '버튼부터 보상까지', note: '버튼 보임은 기기마다 하루 한 번만 세요.',
          render: (R, h) => h.bars([
            { label: '버튼 보임', n: h.sum(R, 'reward_offer') },
            { label: '누름', n: h.sum(R, 'reward_click') },
            { label: '준비 안 됨', n: h.sum(R, 'reward_notready'), cls: 'bad' },
            { label: '끝까지 봄', n: h.sum(R, 'reward_done'), cls: 'good' },
            { label: '중간에 닫음', n: h.sum(R, 'reward_skip') },
          ], h.sum(R, 'reward_offer')) },
        { title: '문구 도감', render: (R, h) => {
            const f = (mode, k) => h.sum(R.filter(c => c.mode === mode), 'fortune', k);
            const cats = [['money', '재물'], ['luck', '행운'], ['bond', '인연'], ['steady', '성실'], ['ease', '여유']];
            return h.bars([
              { label: '오늘 문구 · 새 것', n: f('daily', 'new'), cls: 'good' },
              { label: '오늘 문구 · 이미 있음', n: f('daily', 'dup') },
              { label: '광고 문구 · 새 것', n: f('bonus', 'new'), cls: 'good' },
              { label: '광고 문구 · 이미 있음', n: f('bonus', 'dup') },
              { label: '도감 열기 (위 버튼)', n: h.sum(R.filter(c => c.mode === 'head'), 'dogam_open') },
              { label: '도감 열기 (아래 버튼)', n: h.sum(R.filter(c => c.mode === 'foot'), 'dogam_open') },
              ...cats.map(([k, l]) => ({ label: `${l} 라벨 받음`, n: h.sum(R, 'label', k), cls: 'good' })),
              ...cats.map(([k, l]) => ({ label: `도감에서 ${l} 봄`, n: h.sum(R, 'dogam_cat', k) })),
            ], 0);
          } },
        { title: '모은 문구 · 라벨', sub: '하루 상태', render: (R, h) => h.bars([
            ...[['0-9', '0~9개'], ['10-19', '10~19개'], ['20-39', '20~39개'], ['40-59', '40~59개'], ['60', '60개 다 모음']].map(([k, label]) => ({ label: `문구 ${label}`, n: h.sum(R, 'st_dogam', k) })),
            ...[0, 1, 2, 3, 4, 5].map(k => ({ label: `라벨 ${k}개`, n: h.sum(R, 'st_labels', String(k)), cls: k ? 'good' : '' })),
          ], 0) },
        { title: '한 번 켜서 쓴 시간', render: (R, h) => h.bars([['lt10s', '10초 미만'], ['10-30s', '10~30초'], ['30-60s', '30초~1분'], ['1-3m', '1~3분'], ['3m+', '3분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'session', k) })), h.sum(R, 'session')) },
        { title: '기기 상태', sub: '하루 한 번',
          note: '추적 허용은 iOS만. 추적 허용이 많을수록 광고 단가가 높아요.',
          render: (R, h) => h.bars([
            { label: '추적 허용', n: h.sum(R, 'st_att', 'authorized'), cls: 'good' },
            { label: '추적 거부', n: h.sum(R, 'st_att', 'denied') },
            { label: '알림 켬', n: h.sum(R, 'st_notif', 'on'), cls: 'good' },
            { label: '알림 끔', n: h.sum(R, 'st_notif', 'off') },
            { label: '알림 안 물어봄', n: h.sum(R, 'st_notif', 'unset') },
            { label: '알림 허용 (물었을 때)', n: h.sum(R, 'notif_ask', 'granted'), cls: 'good' },
            { label: '알림 거부 (물었을 때)', n: h.sum(R, 'notif_ask', 'denied') },
            { label: '위젯 없음', n: h.sum(R, 'st_widget', '0') },
            { label: '위젯 있음', n: h.sum(R, 'st_widget', '1') + h.sum(R, 'st_widget', '2') + h.sum(R, 'st_widget', '3+'), cls: 'good' },
            { label: '소리 끔', n: h.sum(R, 'st_sound', 'off') },
            { label: '다크 모드', n: h.sum(R, 'st_theme', 'dark') },
          ]) },
      ],
    },
    {
      // 소음 합창단: Pogl판과 앱이 같은 서버(choir-api)에 남긴다. 이벤트 목록은 그 저장소 worker/src/stats.js
      id: 'choir', name: '소음 합창단', icon: '🏢', stats: true,
      platforms: [['pogl', '포글']], // pogl.com에 올린 웹 빌드
      labels: { start: '만들기 시작', end: '노래 공개', perOpen: '실행당 공개' },
      filters: [{ id: 'mode', all: '모든 방식', options: [['solo', '혼자 만들기'], ['chain', '이어 붙이기']],
        match: (c, v) => c.mode === v || !['game_start', 'game_end', 'publish_open'].includes(c.ev) }],
      tiles: (R, h) => [[h.fmt(h.sum(R, 'song_open')), '노래 듣기'], [h.fmt(h.sum(R, 'resume')), '이어서 만들기'], [h.fmt(h.sum(R, 'client_error')), '오류']],
      daily: [['노래 듣기', (by, d) => by('song_open', d)], ['신고', (by, d) => by('report', d)], ['오류', (by, d) => by('client_error', d)]],
      sections: [
        { title: '다시 오는 비율', sub: '처음 켠 날별', note: '그날 처음 기록된 기기가 1일·7일·30일 뒤에 다시 켰는지예요.',
          render: (R, h, data) => {
            const rows = (data && data.retention) || [], p = (a, n) => n ? `${Math.round(a / n * 100)}%` : '–';
            if (!rows.length) return '<p class="note">아직 기록이 없어요.</p>';
            return `<div class="tw"><table><tr><th>처음 켠 날</th><th>기기</th><th>1일 뒤</th><th>7일 뒤</th><th>30일 뒤</th></tr>${rows.slice().reverse().map(r => `<tr><td>${r.day.slice(5)}</td><td>${h.fmt(r.n)}</td><td>${p(r.d1, r.n)}</td><td>${p(r.d7, r.n)}</td><td>${p(r.d30, r.n)}</td></tr>`).join('')}</table></div>`;
          } },
        { title: '공개까지 가는 길', sub: '만들기 시작부터', note: '로그인 안내에서 멈추는 사람이 많은지 보기.',
          render: (R, h) => h.bars([
            { label: '만들기 시작', n: h.sum(R, 'game_start') },
            { label: '공개 창 열기', n: h.sum(R, 'publish_open', 'form') },
            { label: '로그인 안내에서 멈춤', n: h.sum(R, 'publish_open', 'guest'), cls: 'bad' },
            { label: '공개 완료', n: h.sum(R, 'game_end'), cls: 'good' },
            { label: '공개 실패', n: h.sum(R, 'publish_fail'), cls: 'bad' },
          ], h.sum(R, 'game_start')) },
        { title: '로그인', sub: '성공과 실패', note: '로그인 버튼을 누른 결과예요. 창을 닫고 그만둔 것도 실패에 들어갈 수 있어요.',
          render: (R, h) => {
            const L = R.filter(c => c.ev === 'login' && c.mode !== 'dev'), WHY = { USER_CANCELLED: '로그인 창이 닫힘', PLUGIN: '로그인 창 오류', ERROR: '서버 연결 안 됨', LOGIN_REQUIRED: '서버에서 확인 실패', TERMS_REQUIRED: '약관 동의 필요', fail: '이유 모름' };
            const who = [['google', '구글'], ['apple', '애플']].flatMap(([m, label]) => {
              const mine = L.filter(c => c.mode === m), ok = h.sum(mine, 'login', 'ok');
              return [{ label: `${label} 성공`, n: ok, cls: 'good' }, { label: `${label} 실패`, n: h.sum(mine, 'login') - ok, cls: 'bad' }];
            });
            const why = [...new Set(L.map(c => c.k).filter(k => k !== 'ok'))].map(k => ({ label: WHY[k] || k || '이유 모름', n: h.sum(L, 'login', k), cls: 'bad' })).sort((a, b) => b.n - a.n);
            return h.bars(who, h.sum(L, 'login')) + (why.length ? `<p class="note" style="margin:12px 0 6px">실패한 까닭</p>${h.bars(why, 0)}` : '');
          } },
        { title: '내가 이어 붙인 노래', sub: '옆 동 노래 화면의 탭', note: '탭을 누른 횟수예요. 처음에는 「모두 보기」가 열려 있어요.',
          render: (R, h) => h.bars([
            { label: '내가 이어 붙인 노래 보기', n: h.sum(R, 'list_tab', 'joined') },
            { label: '모두 보기로 돌아가기', n: h.sum(R, 'list_tab', 'feed') },
          ], 0) },
        { title: '공개한 노래의 동 수', render: (R, h) => h.bars([1, 2, 3, 4].map(k => ({ label: k === 4 ? '4동 (완성)' : `${k}동`, n: h.sum(R, 'game_end', String(k)), cls: k === 4 ? 'good' : '' })), h.sum(R, 'game_end')) },
        { title: '한 번에 놓은 이웃 수', sub: '화면을 벗어날 때까지',
          render: (R, h) => h.bars([['1-4', '1~4명'], ['5-9', '5~9명'], ['10-19', '10~19명'], ['20-49', '20~49명'], ['50', '50명 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'session', k) })), h.sum(R, 'session')) },
        { title: '인기 이웃', sub: '실행마다 한 번씩 셈', note: '그 이웃을 한 번이라도 놓은 실행 수예요.',
          render: (R, h) => h.bars([['grandpa', '할아버지'], ['baby', '아기'], ['cat', '고양이'], ['washer', '세탁기'], ['hammer', '망치'], ['writer', '작가'], ['singer', '성악'], ['piano', '피아노'], ['trumpet', '트럼펫'], ['dog', '강아지'], ['vacuum', '청소기']]
            .map(([k, label]) => ({ label, n: h.sum(R, 'neighbor', k) })).sort((a, b) => b.n - a.n), h.sum(R, 'open')) },
        { title: '소리 길이', sub: '실행마다 한 번씩 셈', render: (R, h) => h.bars([['n', '보통'], ['l', '길게'], ['t', '더블']].map(([k, label]) => ({ label, n: h.sum(R, 'length', k) })), h.sum(R, 'open')) },
        { title: '신고와 문제',
          render: (R, h) => h.bars([
            { label: '신고 접수', n: h.sum(R, 'report', 'ok') }, { label: '차단', n: h.sum(R, 'block') },
            { label: '저장 안 됨', n: h.sum(R, 'st_save', 'none'), cls: 'bad' }, { label: '소리 불러오기 실패', n: h.sum(R, 'sound_fail'), cls: 'bad' }, { label: '화면 오류', n: h.sum(R, 'client_error'), cls: 'bad' },
          ], 0) },
      ],
    },
    {
      // 해담호 (haedamho/server 비공개 저장소 worker/, haedam-api). 이벤트 목록은 그 저장소 worker/src/events.ts
      // game = 낚시터 번호(1~6)
      id: 'haedam', name: '해담호', icon: '🎣', stats: true,
      platforms: [['pc', 'PC 시험']], // Unity 편집기에서 메뉴로 켰을 때만 온다
      labels: { start: '출항', end: '무사 귀환', perOpen: '실행당 귀환' },
      filters: [{ id: 'spot', all: '모든 낚시터', options: HAEDAM_SPOT.map((n, i) => [String(i + 1), `${i + 1}. ${n}`]),
        match: (c, v) => c.game === v || !c.game }],
      tiles: (R, h) => {
        const s = h.sum(R, 'game_start');
        return [[s ? h.pct(h.sum(R, 'sink'), s) : '–', '침몰'], [h.fmt(h.sum(R, 'catch')), '잡은 물고기'], [h.fmt(h.sum(R, 'forge')), '강화'], [h.fmt(h.sum(R, 'client_error')), '오류']];
      },
      daily: [['침몰', (by, d) => by('sink', d)], ['잡음', (by, d) => by('catch', d)], ['강화', (by, d) => by('forge', d)], ['오류', (by, d) => by('client_error', d)]],
      sections: [
        { title: '다시 오는 비율', sub: '처음 켠 날별', note: '그날 처음 기록된 기기가 1일·7일·30일 뒤에 다시 켰는지예요.',
          render: (R, h, data) => {
            const rows = (data && data.retention) || [], p = (a, n) => n ? `${Math.round(a / n * 100)}%` : '–';
            if (!rows.length) return '<p class="note">아직 기록이 없어요.</p>';
            return `<div class="tw"><table><tr><th>처음 켠 날</th><th>기기</th><th>1일 뒤</th><th>7일 뒤</th><th>30일 뒤</th></tr>${rows.slice().reverse().map(r => `<tr><td>${r.day.slice(5)}</td><td>${h.fmt(r.n)}</td><td>${p(r.d1, r.n)}</td><td>${p(r.d7, r.n)}</td><td>${p(r.d30, r.n)}</td></tr>`).join('')}</table></div>`;
          } },
        { title: '튜토리얼', sub: '어디까지 갔나', note: '숫자가 크게 줄어드는 곳이 그만두는 곳이에요. 건너뛴 사람은 아래에 따로 있어요.',
          render: (R, h) => {
            const at = k => h.sum(R, 'tut', String(k)), skip = h.sum(R, 'tut_skip');
            return h.bars([
              ...[[0, '처음 화면'], [1, '첫 출항'], [2, '돌아와서 팔기'], [3, '수족관에 넣기'], [5, '낚싯대 강화'], [8, '배 강화'], [9, '마지막 인사']].map(([k, label]) => ({ label, n: at(k) })),
              { label: '끝까지 함', n: Math.max(0, at(100) - skip), cls: 'good' },
              { label: '건너뜀', n: skip, cls: 'bad' },
            ], at(0));
          } },
        { title: '낚시터별 출항', sub: '귀환과 침몰', note: '침몰이 너무 많은 낚시터는 어렵고, 거의 없으면 쉬운 곳이에요.',
          render: (R, h) => {
            const n = (ev, g) => R.reduce((a, c) => a + (c.ev === ev && c.game === g ? c.n : 0), 0);
            const rows = HAEDAM_SPOT.map((name, i) => { const g = String(i + 1), s = n('game_start', g), k = n('sink', g); return s || k ? `<tr><td>${g}. ${name}</td><td>${h.fmt(s)}</td><td>${h.fmt(n('game_end', g))}</td><td>${h.fmt(k)}</td><td>${s ? h.pct(k, s) : '–'}</td></tr>` : ''; }).join('');
            return rows ? `<div class="tw"><table><tr><th>낚시터</th><th>출항</th><th>귀환</th><th>침몰</th><th>침몰률</th></tr>${rows}</table></div>` : '<div class="empty">아직 기록이 없어요</div>';
          } },
        { title: '한 번 출항해서 걸린 시간', render: (R, h) => h.bars([['lt1', '1분 미만'], ['1-3', '1~3분'], ['3-5', '3~5분'], ['5-10', '5~10분'], ['10+', '10분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'trip_time', k) })), h.sum(R, 'trip_time')) },
        { title: '무사히 가져온 마리 수', sub: '귀환 한 번에', render: (R, h) => h.bars([['0', '빈손', 'bad'], ['1-2', '1~2마리'], ['3-5', '3~5마리'], ['6-10', '6~10마리'], ['11+', '11마리 이상', 'good']].map(([k, label, cls]) => ({ label, n: h.sum(R, 'game_end', k), cls })), h.sum(R, 'game_end')) },
        { title: '잡은 등급', sub: '낚시터를 골라 볼 수 있어요', render: (R, h) => h.bars([['g0', '쓰레기'], ...[1, 2, 3, 4, 5, 6, 7, 8].map(k => [`g${k}`, `${k}등급`])].map(([k, label]) => ({ label, n: h.sum(R, 'catch', k), cls: k > 'g4' ? 'hi' : '' })).filter((x, i) => i < 5 || x.n), h.sum(R, 'catch')) },
        { title: '놓친 까닭', sub: '잡은 것과 견주어',
          render: (R, h) => h.bars([
            { label: '잡음', n: h.sum(R, 'catch'), cls: 'good' },
            ...[['early', '너무 일찍 당김'], ['late', '늦게 당김'], ['zone', '초록 칸을 벗어남'], ['slack', '줄이 느슨함'], ['snap', '줄이 끊어짐']].map(([k, label]) => ({ label, n: h.sum(R, 'miss', k), cls: 'bad' })),
          ], h.sum(R, 'catch') + h.sum(R, 'miss')) },
        { title: '레벨에 닿은 수', sub: '성장이 어디서 느려지나', note: '5레벨마다 새 낚시터가 열려요.',
          render: (R, h) => h.bars([2, 3, 4, 5, 7, 10, 15, 20, 25, 30].map(k => ({ label: `${k}레벨`, n: h.sum(R, 'level', String(k)), cls: k % 5 === 0 ? 'hi' : '' })), h.sum(R, 'level', '2')) },
        { title: '지금 레벨', sub: '하루 한 번', render: (R, h) => h.bars([['1-4', '1~4'], ['5-9', '5~9'], ['10-14', '10~14'], ['15-19', '15~19'], ['20-24', '20~24'], ['25+', '25~30']].map(([k, label]) => ({ label: `${label}레벨`, n: h.sum(R, 'st_lv', k) })), h.sum(R, 'st_lv')) },
        { title: '강화 결과', note: '튜토리얼 강화는 빠져 있어요.',
          render: (R, h) => [['rod', '낚싯대'], ['boat', '배']].map(([m, name]) => { const M = R.filter(c => c.ev === 'forge' && c.mode === m);
            return h.bars([['great', '대성공', 'good'], ['good', '성공', 'good'], ['fail', '실패', 'bad'], ['drop', '레벨 하락', 'bad']].map(([k, label, cls]) => ({ label: `${name} ${label}`, n: h.sum(M, 'forge', k), cls })), h.sum(M, 'forge')); }).join('') },
        { title: '골드가 모자란 곳', sub: '눌렀는데 못 함', note: '한곳에 몰리면 그곳 값이 비싸다는 뜻이에요. 강화 단추는 골드가 모자라면 처음부터 흐리게 보여요.',
          render: (R, h) => h.bars([['shop', '상점 (찌)'], ['smith', '대장간 (낚싯대)'], ['pier', '선착장 (배)'], ['aqua', '수족관 넓히기']].map(([k, label]) => ({ label, n: h.sum(R, 'no_gold', k) })), h.sum(R, 'no_gold')) },
        { title: '찌', sub: '산 개수 · 달고 나간 찌',
          render: (R, h) => { const N = ['기본 찌', '새우 찌', '오징어 찌', '황금 찌']; return h.bars([
            ...[1, 2, 3].map(k => ({ label: `${N[k]} 산 개수`, n: h.sum(R, 'bait_buy', String(k)), cls: 'hi' })),
            ...[0, 1, 2, 3].map(k => ({ label: `${N[k]} 달고 출항`, n: h.sum(R, 'game_start', String(k)) })),
          ]); } },
        { title: '마을에서 한 일',
          render: (R, h) => { const m = v => R.filter(c => c.mode === v); return h.bars([
            { label: '한 마리씩 판 물고기', n: h.sum(m('one'), 'sell') },
            { label: '한꺼번에 판 물고기', n: h.sum(m('all'), 'sell') },
            { label: '수족관에 넣음', n: h.sum(R, 'tank_put') },
            { label: '수족관 넓힘', n: h.sum(R, 'tank_grow') },
            { label: '도감 새 등록', n: h.sum(R, 'dex_new'), cls: 'good' },
            { label: '배 수리', n: h.sum(R, 'repair') },
            { label: '의뢰 보상 받음', n: h.sum(R, 'quest', 'one'), cls: 'good' },
            { label: '의뢰 셋 다 끝냄', n: h.sum(R, 'quest', 'bonus'), cls: 'good' },
            { label: '의뢰 바꿈', n: h.sum(R, 'quest_swap') },
          ]); } },
        { title: '로그인과 기록 보관', note: '기록이 엇갈림은 두 휴대폰에서 따로 해서 고르게 한 횟수예요.',
          render: (R, h) => { const m = v => R.filter(c => c.mode === v); return h.bars([
            { label: '구글 로그인', n: h.sum(m('google'), 'login', 'new') + h.sum(m('google'), 'login', 'back'), cls: 'good' },
            { label: '애플 로그인', n: h.sum(m('apple'), 'login', 'new') + h.sum(m('apple'), 'login', 'back'), cls: 'good' },
            { label: '그중 처음 온 계정', n: h.sum(R, 'login', 'new') },
            { label: '로그인 실패', n: h.sum(R, 'login', 'fail'), cls: 'bad' },
            { label: '보관된 기록을 받아 옴', n: h.sum(R, 'cloud', 'pull') },
            { label: '기록이 엇갈림', n: h.sum(R, 'cloud', 'clash') },
            { label: '계정 지움', n: h.sum(R, 'account_del') },
          ]); } },
        { title: '보상 광고', sub: '어디서 끝까지 봤나', note: '광고 없음은 눌렀는데 보여 줄 광고가 없던 횟수예요.',
          render: (R, h) => h.bars([
            ...[['repair', '배 30% 수리'], ['bait', '무료 오징어 찌'], ['quest', '의뢰 바꾸기'], ['keep', '침몰 뒤 물고기 지키기']].map(([m, label]) => ({ label, n: h.sum(R.filter(c => c.mode === m), 'ad', 'done'), cls: 'good' })),
            { label: '중간에 닫음', n: h.sum(R, 'ad', 'skip') },
            { label: '광고 없음', n: h.sum(R, 'ad', 'none'), cls: 'bad' },
          ], h.sum(R, 'ad')) },
        { title: '한 번 켜서 쓴 시간', render: (R, h) => h.bars([['lt1', '1분 미만'], ['1-3', '1~3분'], ['3-10', '3~10분'], ['10-30', '10~30분'], ['30+', '30분 이상']].map(([k, label]) => ({ label, n: h.sum(R, 'session', k) })), h.sum(R, 'session')) },
        { title: '화면 빠르기', sub: '초당 장수 · 하루 한 번', note: '30장 미만이 많으면 그래픽을 더 가볍게 해야 해요.',
          render: (R, h) => h.bars([['55+', '55장 이상', 'good'], ['45-54', '45~54장'], ['30-44', '30~44장'], ['lt30', '30장 미만', 'bad']].map(([k, label, cls]) => ({ label, n: h.sum(R, 'st_fps', k), cls })).concat([{ label: '가벼운 화질로 봄', n: h.sum(R.filter(c => c.mode === 'low'), 'st_fps') }]), h.sum(R, 'st_fps')) },
      ],
    },
    { id: 'bingo', name: '오늘도 빙고', icon: '🔢' },
    { id: 'golf', name: '오늘부터 골퍼', icon: '⛳' },
    { id: 'cube', name: '틈틈이 큐브', icon: '🧊' },
    { id: 'exrate', name: '환율 기록', icon: '💱' },
    { id: 'foldable', name: '펼쳐 뽑기', icon: '📱' },
    { id: 'folderphone', name: '마법의 폴더폰', icon: '🔮' },
    { id: 'dingdong', name: '딩동메모', icon: '🔔' },
  ];
})();
