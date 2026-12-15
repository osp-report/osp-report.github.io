// wrangler.toml의 [[services]] 중 Cloudflare 계정에 아직 없는 Worker를 가리키는 것을 빼고 다시 쓴다.
// 서비스 바인딩이 없는 Worker를 가리키면 배포 전체가 실패하기 때문 (코드는 바인딩이 없으면 "연결되지 않았어요"로 처리한다).
// 쓰는 값: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? 'wrangler.toml';
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) { console.log('Cloudflare 값이 없어 건너뜀'); process.exit(0); }

const text = readFileSync(file, 'utf8');
// 주석 줄을 포함한 [[services]] 블록 단위로 나눈다
const re = /(?:^#[^\n]*\n)*^\[\[services\]\]\nbinding = "([^"]+)"\nservice = "([^"]+)"\n/gm;
const blocks = [...text.matchAll(re)];
const exists = new Map();
for (const [, , service] of blocks) {
  if (exists.has(service)) continue;
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${encodeURIComponent(service)}/settings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (r.status === 404) exists.set(service, false);
  else if (r.ok) exists.set(service, true);
  else { console.log(`::warning::${service} 확인 실패 (${r.status}) — 그대로 둠`); exists.set(service, true); }
}
let out = text;
for (const [block, binding, service] of blocks) {
  if (exists.get(service) === false) {
    out = out.replace(block, '');
    console.log(`::warning::${service} Worker가 아직 없어 ${binding} 연결을 빼고 배포해요 (그 앱 서버를 배포한 뒤 다시 실행하면 연결돼요)`);
  }
}
if (out !== text) writeFileSync(file, out);
console.log(`서비스 확인: ${[...exists].map(([s, ok]) => `${s}=${ok ? '있음' : '없음'}`).join(', ')}`);
