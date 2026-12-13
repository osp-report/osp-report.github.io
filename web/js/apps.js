/**
 * 앱 목록 (화면 쪽). stats: true인 앱만 분석을 불러온다 (서버 worker/src/apps.ts에도 같은 id가 있어야 해요).
 *
 * 앱 기록은 오늘도 당구와 같은 모양을 쓴다:
 *   counts:  [{ day, ev, plat, ver, mode, game, k, n }]   날짜별 이벤트 횟수
 *   devices: [{ day, plat, ver, n }]                      날짜별 기기 수
 * 모든 앱에 공통으로 open(실행), game_start(시작), game_end(끝) 이벤트를 쓰면 기본 화면이 그대로 나온다.
 * 앱마다 따로 보고 싶은 건 sections에 카드로 넣는다. 없는 이벤트는 "모든 이벤트" 표에서 볼 수 있다.
 */
(function () {
  const DANGGU_GAME = { '4': '4구', '3': '3구', '8': '포켓볼' };
  const DANGGU_MODE = { solo: '혼자', duo: '같이', online: '온라인' };

  window.REPORT_APPS = [
    {
      id: 'danggu', name: '오늘도 당구', icon: '🎱', stats: true,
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
        { title: '안내선+', sub: '한 판에 몇 번 썼나 (앱만)', note: '3번을 다 써야 보상형 광고 버튼이 나와요.',
          render: (R, h) => h.bars([0, 1, 2, 3, 4].map(k => ({ label: k === 4 ? '4번 (광고 충전)' : `${k}번`, n: h.sum(R, 'item_game', String(k)), cls: k >= 3 ? 'hi' : '' })), h.sum(R, 'item_game')) },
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
        return [[h.fmt(h.sum(R, 'reward_done')), '보상형 끝까지 봄'], [s ? h.pct(q, s) : '–', '접다가 그만둠'], [h.fmt(h.sum(R, 'wish_done')), '천 마리 완성']];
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
        { title: '보상형 광고', sub: '버튼부터 보상까지', note: '버튼 보임은 기기마다 하루 한 번만 세요.',
          render: (R, h) => h.bars([
            { label: '버튼 보임', n: h.sum(R, 'reward_offer') },
            { label: '누름', n: h.sum(R, 'reward_click') },
            { label: '준비 안 됨', n: h.sum(R, 'reward_notready'), cls: 'bad' },
            { label: '끝까지 봄', n: h.sum(R, 'reward_done'), cls: 'good' },
            { label: '중간에 닫음', n: h.sum(R, 'reward_skip') },
          ], h.sum(R, 'reward_offer')) },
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
    // 분석을 넣으면 stats: true로 바꾸고 서버(worker/src/apps.ts, wrangler.toml)에도 추가해요.
    { id: 'yahchoo', name: '오늘도 야추', icon: '🎲' },
    { id: '4s', name: '4S 챌린지 - 숫자야구', icon: '⚾' },
    { id: 'bingo', name: '오늘도 빙고', icon: '🔢' },
    { id: 'golf', name: '오늘부터 골퍼', icon: '⛳' },
    { id: 'cube', name: '틈틈이 큐브', icon: '🧊' },
    { id: 'handon', name: '하루 한돈', icon: '🪙' },
    { id: 'onehouse', name: '한지붕 가계부', icon: '🏠' },
    { id: 'memo', name: '한지붕 메모', icon: '📝' },
    { id: 'exrate', name: '환율 기록', icon: '💱' },
    { id: 'foldable', name: '펼쳐 뽑기', icon: '📱' },
    { id: 'folderphone', name: '마법의 폴더폰', icon: '🔮' },
    { id: 'dingdong', name: '딩동메모', icon: '🔔' },
  ];
})();
