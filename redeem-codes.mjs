// Auto-redeem HoYoLAB gift codes for Genshin Impact, Honkai: Star Rail and
// Zenless Zone Zero. Code list: hoyo-codes.seria.moe. Redemption uses the
// HoYoLAB "Hyl" endpoints, which accept the same COOKIE secret as the daily
// check-in workflow.
import fs from 'node:fs';

const COOKIE = process.env.COOKIE;
if (!COOKIE) throw new Error('COOKIE secret is not set');

const GAMES = {
  genshin: {
    list: 'genshin',
    biz: 'hk4e_global',
    uid: '689272492',
    region: 'os_usa',
    url: 'https://public-operation-hk4e.hoyolab.com/common/apicdkey/api/webExchangeCdkeyHyl',
  },
  hsr: {
    list: 'hkrpg',
    biz: 'hkrpg_global',
    uid: '624236368',
    region: 'prod_official_usa',
    url: 'https://public-operation-hkrpg.hoyolab.com/common/apicdkey/api/webExchangeCdkeyHyl',
  },
  zzz: {
    list: 'nap',
    biz: 'nap_global',
    uid: '1316407128',
    region: 'prod_gf_jp',
    url: 'https://public-operation-nap.hoyolab.com/common/apicdkey/api/webExchangeCdkeyHyl',
  },
};

const STATE_FILE = 'redeem-state.json';
const CODE_LIST = 'https://hoyo-codes.seria.moe/codes?game=';
const HEADERS = {
  accept: 'application/json, text/plain, */*',
  'x-rpc-app_version': '2.34.1',
  'x-rpc-client_type': '4',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
let failed = false;
let attempted = 0;

async function fetchCodes(list) {
  const res = await fetch(CODE_LIST + list, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`code list HTTP ${res.status} for ${list}`);
  const json = await res.json();
  return (json.codes || []).filter((c) => c.status === 'OK').map((c) => c.code);
}

for (const [game, cfg] of Object.entries(GAMES)) {
  state[game] = state[game] || {};
  let codes;
  try {
    codes = await fetchCodes(cfg.list);
  } catch (e) {
    console.log(`[${game}] code list failed: ${e.message}`);
    failed = true;
    continue;
  }

  const fresh = codes.filter((c) => !(c in state[game]));
  console.log(`[${game}] ${codes.length} active codes, ${fresh.length} untried`);

  for (const code of fresh) {
    const url = `${cfg.url}?lang=en&game_biz=${cfg.biz}&uid=${cfg.uid}&region=${cfg.region}&cdkey=${encodeURIComponent(code)}`;
    let json = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch(url, { headers: { ...HEADERS, cookie: COOKIE } });
        json = await res.json();
      } catch (e) {
        console.log(`[${game}] ${code}: request failed — ${e.message}`);
        json = null;
        await sleep(3000);
        continue;
      }
      if (json.retcode !== -2016) break; // cooldown -> wait and retry
      await sleep(3200);
    }
    if (!json) { failed = true; continue; }
    const rc = json.retcode;
    if (rc === -2016) {
      // Still rate-limited: leave it out of state so the next run picks it up.
      console.log(`[${game}] ${code}: ${rc} cooldown, will retry next run`);
      continue;
    }
    state[game][code] = { retcode: rc, message: json.message || '', at: new Date().toISOString() };
    const ok = rc === 0 || rc === -2017 || rc === -2018;
    if (!ok) failed = true;
    console.log(`[${game}] ${code}: ${rc} ${json.message || ''}${rc === 0 && json.data && json.data.msg ? ' — ' + json.data.msg : ''}`);
    attempted++;
    await sleep(3200);
  }
}

fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1) + '\n');
console.log(`done: ${attempted} new attempts`);
process.exitCode = failed ? 1 : 0;
\n// --- ZZZ gacha stats (printed for on-demand inspection) ---\nasync function printZzzGacha() {\n  try {\n    const B = 'https://sg-act-public-api.hoyolab.com/event/nap_gacha_record/api/zzz/';\n    const Q = 'uid=1316407128&region=prod_gf_jp&lang=en-us';\n    const g = async (u) => (await fetch(u, { headers: { cookie: COOKIE } })).json();\n    const idx = await g(B + 'index?' + Q);\n    const cur = await g(B + 'cur_pool_stat?' + Q + '&gacha_type=2');\n    const hist = await g(B + 'hist_pool_stat?' + Q + '&gacha_type=2&vers=3.4,3.3,3.1,2.7,2.6,2.4');\n    console.log('ZZZ_GACHA ' + JSON.stringify({ idx: idx.data, cur: cur.data, hist: hist.data }));\n  } catch (e) { console.log('ZZZ_GACHA_ERR ' + e.message); }\n}\nawait printZzzGacha();\n// --- ZZZ gacha stats (printed for on-demand inspection) ---
async function printZzzGacha() {
  try {
    const B = 'https://sg-act-public-api.hoyolab.com/event/nap_gacha_record/api/zzz/';
    const Q = 'uid=1316407128&region=prod_gf_jp&lang=en-us';
    const g = async (u) => (await fetch(u, { headers: { cookie: COOKIE } })).json();
    const idx = await g(B + 'index?' + Q);
    const cur = await g(B + 'cur_pool_stat?' + Q + '&gacha_type=2');
    const hist = await g(B + 'hist_pool_stat?' + Q + '&gacha_type=2&vers=3.4,3.3,3.1,2.7,2.6,2.4');
    console.log('ZZZ_GACHA ' + JSON.stringify({ idx: idx.data, cur: cur.data, hist: hist.data }));
  } catch (e) { console.log('ZZZ_GACHA_ERR ' + e.message); }
}
await printZzzGacha();

