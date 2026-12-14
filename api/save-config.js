const crypto = require('crypto');

const PW_HASH = '04791dc6eea8faa8850cafa65b34829f067549c15ca9b38db1cfe8235ac94b09';

function isPosNum(v, max = 1e9) {
  return typeof v === 'number' && isFinite(v) && v >= 0 && v <= max;
}

// 小時、百分比允許一位小數（例：5.5 小時、6.2%）
function round1(v) {
  return Math.round(Number(v) * 10) / 10;
}

function validateConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return 'Config must be an object';
  if (!Array.isArray(cfg.flavors)) return 'flavors must be an array';
  if (cfg.flavors.length < 1 || cfg.flavors.length > 5) return 'flavors length must be 1-5';
  // active（目前在賣）可缺省，缺省視為 true
  for (const fl of cfg.flavors) {
    if (!fl || typeof fl.name !== 'string' || !fl.name.trim()) return 'Invalid flavor name';
    if (fl.active !== undefined && typeof fl.active !== 'boolean') return 'Invalid flavor active';
  }
  if (!Array.isArray(cfg.types)) return 'types must be an array';
  if (cfg.types.length < 1 || cfg.types.length > 4) return 'types length must be 1-4';
  for (const tp of cfg.types) {
    if (!tp || typeof tp.name !== 'string' || !tp.name.trim()) return 'Invalid type name';
    if (tp.active !== undefined && typeof tp.active !== 'boolean') return 'Invalid type active';
  }
  if (!Array.isArray(cfg.matrix) || cfg.matrix.length !== cfg.flavors.length) {
    return 'matrix rows must match flavors length';
  }
  for (const row of cfg.matrix) {
    if (!Array.isArray(row) || row.length !== cfg.types.length) {
      return 'matrix columns must match types length';
    }
    for (const cell of row) {
      if (!cell || typeof cell !== 'object') return 'Invalid matrix cell';
      if (!isPosNum(cell.price, 10000) || cell.price <= 0) return 'Invalid cell price';
      if (!isPosNum(cell.gm, 100)) return 'Invalid cell gm';
    }
  }
  const d = cfg.defaults;
  if (!d || typeof d !== 'object') return 'defaults missing';
  const o = d.operations;
  if (!o) return 'operations missing';
  if (o.weekdayDays === undefined && o.days !== undefined) {
    return '頁面版本過舊，請重新整理後再存檔';
  }
  if (!isPosNum(o.weekdayDays, 5))   return 'Invalid weekdayDays';
  if (!isPosNum(o.weekdayHours, 24)) return 'Invalid weekdayHours';
  if (!isPosNum(o.weekendDays, 2))   return 'Invalid weekendDays';
  if (!isPosNum(o.weekendHours, 24)) return 'Invalid weekendHours';
  if (o.weekdayDays * o.weekdayHours + o.weekendDays * o.weekendHours <= 0) {
    return '每週營業時數必須大於 0';
  }
  const s = d.staffing;
  if (!s) return '頁面版本過舊，請重新整理後再存檔';
  // 正職：本薪、伙食費、公司負擔率三欄都可缺省。
  // 舊頁面（尚未重新整理）只送 fulltimeCost 總額 → 接受，cleanConfig 會拆成三欄
  if (s.fulltimeBase !== undefined && !isPosNum(s.fulltimeBase, 1e7)) return '正職本薪不可為負數';
  if (s.fulltimeMeal !== undefined && !isPosNum(s.fulltimeMeal, 1e6)) return '正職伙食費不可為負數';
  if (s.fulltimeOnCostPct !== undefined && !isPosNum(s.fulltimeOnCostPct, 60)) {
    return '正職公司負擔率須介於 0–60%';
  }
  if (s.fulltimeCost !== undefined && !isPosNum(s.fulltimeCost, 1e7)) return 'Invalid fulltimeCost';
  if (!isPosNum(s.ptHours, 744))      return 'Invalid ptHours';
  if (!isPosNum(s.ptWage, 2000))      return 'Invalid ptWage';
  if (!isPosNum(s.ptOnCostPct, 100))  return 'Invalid ptOnCostPct';
  const f = d.fixedCosts;
  if (!f) return 'fixedCosts missing';
  if (!isPosNum(f.rent, 1e6))         return 'Invalid rent';
  if (!isPosNum(f.utilities, 1e6))    return 'Invalid utilities';
  if (!isPosNum(f.depreciation, 1e6)) return 'Invalid depreciation';
  if (typeof f.depreciationEnabled !== 'boolean') return 'Invalid depreciationEnabled';
  // 其他固定成本（保險、記帳、網路、POS 月費…）可缺省，缺省視為 0
  if (f.other !== undefined && !isPosNum(f.other, 1e6)) return 'Invalid other fixed cost';
  if (d.b2b !== undefined) {
    if (typeof d.b2b !== 'object' || d.b2b === null) return 'Invalid b2b';
    if (!isPosNum(d.b2b.rebate, 100)) return 'Invalid b2b.rebate';
  }
  // 酒場銷售總營業額（月）可缺省，缺省視為 0（= 用逐品項月售量算）
  if (d.b2bRevenue !== undefined && !isPosNum(d.b2bRevenue, 1e8)) return 'Invalid b2bRevenue';
  // 產品設定模式：簡易（平均毛利率＋平均單價）／進階（口味 × 品項）。三欄都可缺省（舊 config）
  if (d.productMode !== undefined && d.productMode !== 'simple' && d.productMode !== 'advanced') {
    return '產品設定模式只能是 simple 或 advanced';
  }
  if (d.simpleGm !== undefined && !isPosNum(d.simpleGm, 100)) return '平均毛利率須介於 0–100%';
  if (d.simpleAvgPrice !== undefined && !(isPosNum(d.simpleAvgPrice, 10000) && round1(d.simpleAvgPrice) > 0)) {
    return '平均單價必須大於 0（上限 10,000 元）';
  }
  if (d.salesMix !== undefined) {
    if (!Array.isArray(d.salesMix)) return 'salesMix must be an array';
    for (const row of d.salesMix) {
      if (!Array.isArray(row)) return 'salesMix row must be an array';
      for (const v of row) {
        if (!isPosNum(v, 100)) return 'Invalid salesMix value';
      }
    }
  }
  return null;
}

// 舊格式只有正職總額 → 拆成本薪＋伙食費＋負擔率（伙食費 2,167、負擔率 19.5%；與 index.html 同一算法）
const FT_MEAL_DEFAULT = 2167;
const FT_ONCOST_DEFAULT = 19.5;
function splitFulltimeCost(total) {
  const beforeOnCost = Math.max(0, Number(total) || 0) / (1 + FT_ONCOST_DEFAULT / 100);
  return {
    fulltimeBase:      Math.max(0, Math.round(beforeOnCost - FT_MEAL_DEFAULT)),
    fulltimeMeal:      Math.min(FT_MEAL_DEFAULT, Math.round(beforeOnCost)),  // 總額 0（全兼職）→ 伙食費也 0
    fulltimeOnCostPct: FT_ONCOST_DEFAULT
  };
}
function cleanFulltime(s) {
  const hasNew = s.fulltimeBase !== undefined || s.fulltimeMeal !== undefined || s.fulltimeOnCostPct !== undefined;
  if (!hasNew && s.fulltimeCost !== undefined) return splitFulltimeCost(s.fulltimeCost);
  // 新格式：有送才寫，缺省不寫（頁面讀到缺省用內建預設值）
  return {
    ...(s.fulltimeBase !== undefined ? { fulltimeBase: Math.round(Number(s.fulltimeBase)) } : {}),
    ...(s.fulltimeMeal !== undefined ? { fulltimeMeal: Math.round(Number(s.fulltimeMeal)) } : {}),
    ...(s.fulltimeOnCostPct !== undefined ? { fulltimeOnCostPct: round1(s.fulltimeOnCostPct) } : {})
  };
}

function cleanConfig(cfg) {
  return {
    flavors: cfg.flavors.map(fl => ({ name: String(fl.name).trim(), active: fl.active !== false })),
    types:   cfg.types.map(tp => ({ name: String(tp.name).trim(), active: tp.active !== false })),
    matrix:  cfg.matrix.map(row => row.map(cell => ({
      price: Math.round(Number(cell.price)),
      gm:    round1(cell.gm)   // 由食材成本反推的毛利率會有 1 位小數
    }))),
    defaults: {
      operations: {
        weekdayDays:  Math.round(Number(cfg.defaults.operations.weekdayDays)),
        weekdayHours: round1(cfg.defaults.operations.weekdayHours),
        weekendDays:  Math.round(Number(cfg.defaults.operations.weekendDays)),
        weekendHours: round1(cfg.defaults.operations.weekendHours)
      },
      staffing: {
        ...cleanFulltime(cfg.defaults.staffing),
        ptHours:      round1(cfg.defaults.staffing.ptHours),
        ptWage:       Math.round(Number(cfg.defaults.staffing.ptWage)),
        ptOnCostPct:  round1(cfg.defaults.staffing.ptOnCostPct)
      },
      fixedCosts: {
        rent:                Math.round(Number(cfg.defaults.fixedCosts.rent)),
        utilities:           Math.round(Number(cfg.defaults.fixedCosts.utilities)),
        depreciation:        Math.round(Number(cfg.defaults.fixedCosts.depreciation)),
        depreciationEnabled: !!cfg.defaults.fixedCosts.depreciationEnabled,
        other:               Math.round(Number(cfg.defaults.fixedCosts.other) || 0)
      },
      b2b: cfg.defaults.b2b ? {
        rebate: Math.round(Number(cfg.defaults.b2b.rebate))
      } : { rebate: 10 },   // 沒送 b2b 時用預設返利 10%（與 index.html／config.json 一致）
      b2bRevenue: Math.round(Number(cfg.defaults.b2bRevenue) || 0),
      // 缺省就不寫，頁面讀到缺省時用簡易模式＋內建初始值
      ...(cfg.defaults.productMode !== undefined ? { productMode: cfg.defaults.productMode } : {}),
      ...(cfg.defaults.simpleGm !== undefined ? { simpleGm: round1(cfg.defaults.simpleGm) } : {}),
      ...(cfg.defaults.simpleAvgPrice !== undefined ? { simpleAvgPrice: round1(cfg.defaults.simpleAvgPrice) } : {}),
      ...(cfg.defaults.salesMix ? {
        // 對齊 flavors × types：多的截掉、缺的補 0（避免舊形狀殘留造成錯位）
        salesMix: cfg.flavors.map((_, fi) => cfg.types.map((_, ti) => {
          const row = cfg.defaults.salesMix[fi];
          return Math.round(Number(row && row[ti]) || 0);
        }))
      } : {})
    }
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const { password, config } = body;

  if (!password || !config) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const hash = crypto.createHash('sha256').update(password).digest('hex');
  if (hash !== PW_HASH) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const err = validateConfig(config);
  if (err) return res.status(400).json({ error: err });

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) {
    return res.status(500).json({ error: 'Server missing GITHUB_TOKEN or GITHUB_REPO' });
  }

  const path = 'config.json';
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${path}`;

  let sha;
  const getRes = await fetch(`${apiUrl}?ref=main`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'aikyo-bep-cms'
    }
  });
  if (getRes.ok) {
    const data = await getRes.json();
    sha = data.sha;
  } else if (getRes.status !== 404) {
    const detail = await getRes.text();
    console.error('[save-config] GitHub GET failed', getRes.status, detail);
    return res.status(500).json({
      error: `Failed to fetch current file (${getRes.status})`,
      status: getRes.status,
      detail
    });
  }

  const cleaned = cleanConfig(config);
  const newContent = JSON.stringify(cleaned, null, 2) + '\n';
  const b64 = Buffer.from(newContent, 'utf-8').toString('base64');

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'aikyo-bep-cms'
    },
    body: JSON.stringify({
      message: 'chore: update config.json',
      content: b64,
      sha,
      branch: 'main'
    })
  });

  if (!putRes.ok) {
    const detail = await putRes.text();
    console.error('[save-config] GitHub PUT failed', putRes.status, detail);
    return res.status(500).json({
      error: `GitHub API failed (${putRes.status})`,
      status: putRes.status,
      detail
    });
  }

  const result = await putRes.json();
  return res.status(200).json({
    ok: true,
    commit: result.commit && result.commit.sha,
    config: cleaned
  });
};
