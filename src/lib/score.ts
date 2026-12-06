export type Bar = { close: number; high: number; low: number; volume: number };

export type Signal = { text: string; tone: "up" | "down" | "flat" };

export type AgentScore = {
  id: string;
  label: string;
  weight: number;
  score: number;
  signals: Signal[];
  note: string;
};

export const WEIGHTS: Record<string, number> = {
  technical: 0.2,
  news: 0.15,
  insider: 0.15,
  fundamental: 0.15,
  options: 0.15,
  macro: 0.1,
  social: 0.05,
  analyst: 0.05,
};

function clamp(v: number) {
  return Math.round(Math.max(-1, Math.min(1, v)) * 10000) / 10000;
}

function push(signals: Signal[], text: string, delta: number) {
  signals.push({
    text,
    tone: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
  });
}

export function rsi(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;
  let avgG = 0;
  let avgL = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) avgG += d;
    else avgL -= d;
  }
  avgG /= period;
  avgL /= period;
  const a = 1 / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgG = a * g + (1 - a) * avgG;
    avgL = a * l + (1 - a) * avgL;
  }
  if (avgL === 0) return 100;
  const rs = avgG / avgL;
  return Math.round((100 - 100 / (1 + rs)) * 100) / 100;
}

function ema(values: number[], span: number): number[] {
  const k = 2 / (span + 1);
  const out: number[] = [];
  let prev = values[0] ?? 0;
  for (const v of values) {
    prev = v * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

export function sma(values: number[], n: number): number | null {
  if (values.length < n) return null;
  let s = 0;
  for (let i = values.length - n; i < values.length; i++) s += values[i];
  return s / n;
}

export function technicalScore(bars: Bar[], price: number): AgentScore {
  const closes = bars.map((b) => b.close);
  const signals: Signal[] = [];
  let score = 0;
  const r = rsi(closes);
  if (r < 25) {
    score += 0.28;
    push(signals, `RSI ${r} deeply oversold`, 1);
  } else if (r < 35) {
    score += 0.16;
    push(signals, `RSI ${r} oversold`, 1);
  } else if (r < 45) {
    score += 0.05;
    push(signals, `RSI ${r} slightly weak`, 1);
  } else if (r > 75) {
    score -= 0.28;
    push(signals, `RSI ${r} deeply overbought`, -1);
  } else if (r > 65) {
    score -= 0.14;
    push(signals, `RSI ${r} overbought`, -1);
  } else if (r > 55) {
    score -= 0.05;
    push(signals, `RSI ${r} extended`, -1);
  } else push(signals, `RSI ${r} neutral`, 0);

  const e12 = ema(closes, 12);
  const e26 = ema(closes, 26);
  const macd = e12.map((v, i) => v - e26[i]);
  const sig = ema(macd, 9);
  const hist = macd[macd.length - 1] - sig[sig.length - 1];
  const prev = macd[macd.length - 2] - sig[sig.length - 2];
  if (hist > 0 && prev <= 0) {
    score += 0.22;
    push(signals, "MACD bullish crossover", 1);
  } else if (hist < 0 && prev >= 0) {
    score -= 0.22;
    push(signals, "MACD bearish crossover", -1);
  } else if (hist > 0) {
    score += 0.09;
    push(signals, `MACD histogram ${hist.toFixed(2)} positive`, 1);
  } else if (hist < 0) {
    score -= 0.09;
    push(signals, `MACD histogram ${hist.toFixed(2)} negative`, -1);
  }

  const s20 = sma(closes, 20);
  const s50 = sma(closes, 50);
  if (s20 != null) {
    if (price > s20) {
      score += 0.09;
      push(signals, "Price above 20-day average", 1);
    } else {
      score -= 0.09;
      push(signals, "Price below 20-day average", -1);
    }
  }
  if (s50 != null) {
    if (price > s50) {
      score += 0.07;
      push(signals, "Price above 50-day average", 1);
    } else {
      score -= 0.07;
      push(signals, "Price below 50-day average", -1);
    }
  }

  if (closes.length >= 20 && s20 != null) {
    const slice = closes.slice(-20);
    let variance = 0;
    for (const c of slice) variance += (c - s20) ** 2;
    const std = Math.sqrt(variance / 20);
    const upper = s20 + 2 * std;
    const lower = s20 - 2 * std;
    const pctB = (price - lower) / (upper - lower + 1e-9);
    if (pctB < 0.1) {
      score += 0.11;
      push(signals, "Price near lower Bollinger band", 1);
    } else if (pctB > 0.9) {
      score -= 0.11;
      push(signals, "Price near upper Bollinger band", -1);
    }
  }

  const week = closes.length >= 6 ? ((price - closes[closes.length - 6]) / closes[closes.length - 6]) * 100 : 0;
  if (week > 3) {
    score += 0.07;
    push(signals, `One-week momentum +${week.toFixed(1)}%`, 1);
  } else if (week < -3) {
    score -= 0.07;
    push(signals, `One-week momentum ${week.toFixed(1)}%`, -1);
  }

  const vols = bars.map((b) => b.volume);
  const vAvg = sma(vols, 20);
  const lastV = vols[vols.length - 1] ?? 0;
  if (vAvg && lastV > vAvg * 1.5) {
    const day = closes.length >= 2 ? price - closes[closes.length - 2] : 0;
    if (day > 0) {
      score += 0.05;
      push(signals, "Heavy volume on an up day", 1);
    } else if (day < 0) {
      score -= 0.05;
      push(signals, "Heavy volume on a down day", -1);
    }
  }

  return {
    id: "technical",
    label: "Technical",
    weight: WEIGHTS.technical,
    score: clamp(score),
    signals,
    note: "RSI, MACD, moving averages, bands, volume",
  };
}

export type Fundamentals = {
  trailingPE?: number | null;
  forwardPE?: number | null;
  earningsGrowth?: number | null;
  revenueGrowth?: number | null;
  profitMargins?: number | null;
  debtToEquity?: number | null;
  returnOnEquity?: number | null;
  pegRatio?: number | null;
};

export function fundamentalScore(f: Fundamentals): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const pe = f.trailingPE;
  if (pe != null && Number.isFinite(pe)) {
    if (pe < 10) {
      score += 0.3;
      push(signals, `P/E ${pe.toFixed(1)} deeply cheap`, 1);
    } else if (pe < 18) {
      score += 0.18;
      push(signals, `P/E ${pe.toFixed(1)} fair`, 1);
    } else if (pe < 30) {
      score += 0.05;
      push(signals, `P/E ${pe.toFixed(1)} slightly elevated`, 1);
    } else if (pe < 50) {
      score -= 0.12;
      push(signals, `P/E ${pe.toFixed(1)} elevated`, -1);
    } else {
      score -= 0.25;
      push(signals, `P/E ${pe.toFixed(1)} expensive`, -1);
    }
  }
  if (f.forwardPE != null && pe != null) {
    if (f.forwardPE < pe) {
      score += 0.1;
      push(signals, "Forward P/E below trailing — earnings expected to grow", 1);
    } else {
      score -= 0.05;
      push(signals, "Forward P/E above trailing — earnings expected to slip", -1);
    }
  }
  const eg = f.earningsGrowth != null ? f.earningsGrowth * 100 : null;
  if (eg != null) {
    if (eg > 25) {
      score += 0.2;
      push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
    } else if (eg > 10) {
      score += 0.12;
      push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
    } else if (eg > 0) {
      score += 0.04;
      push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
    } else if (eg > -10) {
      score -= 0.08;
      push(signals, `EPS growth ${eg.toFixed(0)}%`, -1);
    } else {
      score -= 0.18;
      push(signals, `EPS growth ${eg.toFixed(0)}%`, -1);
    }
  }
  const rg = f.revenueGrowth != null ? f.revenueGrowth * 100 : null;
  if (rg != null) {
    if (rg > 20) {
      score += 0.15;
      push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
    } else if (rg > 8) {
      score += 0.08;
      push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
    } else if (rg > 0) {
      score += 0.02;
      push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
    } else {
      score -= 0.1;
      push(signals, `Revenue ${rg.toFixed(0)}%`, -1);
    }
  }
  const pm = f.profitMargins != null ? f.profitMargins * 100 : null;
  if (pm != null) {
    if (pm > 25) {
      score += 0.12;
      push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
    } else if (pm > 15) {
      score += 0.06;
      push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
    } else if (pm > 5) {
      score += 0.02;
      push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
    } else {
      score -= 0.08;
      push(signals, `Profit margin ${pm.toFixed(0)}%`, -1);
    }
  }
  if (f.debtToEquity != null) {
    const de = f.debtToEquity;
    if (de < 30) {
      score += 0.08;
      push(signals, `Debt/equity ${de.toFixed(0)} light`, 1);
    } else if (de < 100) {
      score += 0.02;
      push(signals, `Debt/equity ${de.toFixed(0)} moderate`, 1);
    } else if (de < 200) {
      score -= 0.06;
      push(signals, `Debt/equity ${de.toFixed(0)} high`, -1);
    } else {
      score -= 0.15;
      push(signals, `Debt/equity ${de.toFixed(0)} heavy`, -1);
    }
  }
  if (f.returnOnEquity != null) {
    const roe = f.returnOnEquity * 100;
    if (roe > 20) {
      score += 0.1;
      push(signals, `ROE ${roe.toFixed(0)}%`, 1);
    } else if (roe > 10) {
      score += 0.05;
      push(signals, `ROE ${roe.toFixed(0)}%`, 1);
    } else if (roe < 0) {
      score -= 0.1;
      push(signals, `ROE ${roe.toFixed(0)}%`, -1);
    }
  }
  if (signals.length === 0) push(signals, "Fundamentals unavailable for this symbol", 0);
  return {
    id: "fundamental",
    label: "Fundamentals",
    weight: WEIGHTS.fundamental,
    score: clamp(score),
    signals,
    note: "Valuation, growth, margins, leverage",
  };
}

export type OptionSnap = {
  putCall: number | null;
  ivPct: number | null;
};

export function optionsScore(o: OptionSnap): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const pc = o.putCall;
  if (pc == null) {
    push(signals, "No listed options", 0);
  } else if (pc < 0.5) {
    score += 0.3;
    push(signals, `Put/call ${pc.toFixed(2)} very call-heavy`, 1);
  } else if (pc < 0.7) {
    score += 0.18;
    push(signals, `Put/call ${pc.toFixed(2)} bullish`, 1);
  } else if (pc < 0.9) {
    score += 0.06;
    push(signals, `Put/call ${pc.toFixed(2)} slightly bullish`, 1);
  } else if (pc < 1.2) {
    score -= 0.05;
    push(signals, `Put/call ${pc.toFixed(2)} slightly bearish`, -1);
  } else if (pc < 1.5) {
    score -= 0.18;
    push(signals, `Put/call ${pc.toFixed(2)} bearish`, -1);
  } else {
    score -= 0.3;
    push(signals, `Put/call ${pc.toFixed(2)} very put-heavy`, -1);
  }
  const iv = o.ivPct;
  if (iv != null) {
    if (iv < 20) {
      score += 0.08;
      push(signals, `Implied vol ${iv.toFixed(0)}% calm`, 1);
    } else if (iv < 35) {
      score += 0.02;
      push(signals, `Implied vol ${iv.toFixed(0)}% normal`, 1);
    } else if (iv < 60) {
      score -= 0.08;
      push(signals, `Implied vol ${iv.toFixed(0)}% elevated`, -1);
    } else {
      score -= 0.18;
      push(signals, `Implied vol ${iv.toFixed(0)}% fearful`, -1);
    }
  }
  return {
    id: "options",
    label: "Options",
    weight: WEIGHTS.options,
    score: clamp(score),
    signals,
    note: "Near-term put/call and implied volatility",
  };
}

export function macroScore(input: {
  spyChg: number | null;
  vix: number | null;
  sectorChg: number | null;
  stockChg: number | null;
  sectorEtf: string | null;
}): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const spy = input.spyChg;
  if (spy == null) push(signals, "Market tape unavailable", 0);
  else if (spy > 3) {
    score += 0.2;
    push(signals, `S&P 500 +${spy.toFixed(1)}% over the month`, 1);
  } else if (spy > 1) {
    score += 0.1;
    push(signals, `S&P 500 +${spy.toFixed(1)}% over the month`, 1);
  } else if (spy < -3) {
    score -= 0.2;
    push(signals, `S&P 500 ${spy.toFixed(1)}% over the month`, -1);
  } else if (spy < -1) {
    score -= 0.1;
    push(signals, `S&P 500 ${spy.toFixed(1)}% over the month`, -1);
  } else push(signals, `S&P 500 ${spy.toFixed(1)}% sideways`, 0);

  const vix = input.vix;
  if (vix != null) {
    if (vix < 15) {
      score += 0.15;
      push(signals, `VIX ${vix.toFixed(1)} low fear`, 1);
    } else if (vix < 20) {
      score += 0.07;
      push(signals, `VIX ${vix.toFixed(1)} calm`, 1);
    } else if (vix < 30) {
      score -= 0.07;
      push(signals, `VIX ${vix.toFixed(1)} uneasy`, -1);
    } else if (vix < 40) {
      score -= 0.18;
      push(signals, `VIX ${vix.toFixed(1)} high fear`, -1);
    } else {
      score -= 0.3;
      push(signals, `VIX ${vix.toFixed(1)} extreme fear`, -1);
    }
  }
  if (input.sectorChg != null && input.sectorEtf) {
    const c = input.sectorChg;
    if (c > 2) {
      score += 0.15;
      push(signals, `Sector ${input.sectorEtf} +${c.toFixed(1)}%`, 1);
    } else if (c < -2) {
      score -= 0.15;
      push(signals, `Sector ${input.sectorEtf} ${c.toFixed(1)}%`, -1);
    } else push(signals, `Sector ${input.sectorEtf} ${c.toFixed(1)}% flat`, 0);
    if (input.stockChg != null) {
      const rel = input.stockChg - c;
      if (rel > 5) {
        score += 0.15;
        push(signals, `Outrunning the sector by ${rel.toFixed(1)} pts`, 1);
      } else if (rel < -5) {
        score -= 0.15;
        push(signals, `Lagging the sector by ${Math.abs(rel).toFixed(1)} pts`, -1);
      }
    }
  }
  return {
    id: "macro",
    label: "Macro",
    weight: WEIGHTS.macro,
    score: clamp(score),
    signals,
    note: "Index, volatility, and sector tape",
  };
}

const BULL = ["upgrade", "beat", "surge", "rally", "record", "strong", "growth", "outperform", "breakthrough", "raised"];
const BEAR = ["downgrade", "miss", "fall", "drop", "weak", "loss", "concern", "risk", "warning", "cut", "underperform", "recall"];

export function newsScore(headlines: string[], weekPct: number, monthPct: number): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  if (weekPct > 4) score += 0.2;
  else if (weekPct > 2) score += 0.1;
  else if (weekPct < -4) score -= 0.2;
  else if (weekPct < -2) score -= 0.1;
  if (monthPct > 8) score += 0.15;
  else if (monthPct > 4) score += 0.08;
  else if (monthPct < -8) score -= 0.15;
  else if (monthPct < -4) score -= 0.08;
  push(signals, `Tape context: week ${weekPct.toFixed(1)}%, month ${monthPct.toFixed(1)}%`, weekPct + monthPct);

  let hits = 0;
  for (const h of headlines.slice(0, 12)) {
    const t = h.toLowerCase();
    const b = BULL.filter((k) => t.includes(k)).length;
    const s = BEAR.filter((k) => t.includes(k)).length;
    score += (b - s) * 0.04;
    hits += b + s;
  }
  if (headlines.length === 0) push(signals, "No fresh headlines", 0);
  else push(signals, `${headlines.length} headlines, ${hits} loaded words`, hits ? score : 0);

  return {
    id: "news",
    label: "News",
    weight: WEIGHTS.news,
    score: clamp(score),
    signals,
    note: "Headline tone plus recent price drift",
  };
}

export function socialScore(bull: number, bear: number, posts: number): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const total = bull + bear;
  if (total <= 0) {
    push(signals, posts ? `${posts} posts, no clear lean` : "Social feeds quiet or blocked", 0);
  } else {
    const ratio = bull / total;
    if (ratio > 0.75) {
      score += 0.35;
      push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
    } else if (ratio > 0.6) {
      score += 0.18;
      push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
    } else if (ratio > 0.45) {
      score += 0.04;
      push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
    } else if (ratio > 0.35) {
      score -= 0.1;
      push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, -1);
    } else {
      score -= 0.25;
      push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, -1);
    }
    push(signals, `${posts} posts scanned`, 0);
  }
  return {
    id: "social",
    label: "Social",
    weight: WEIGHTS.social,
    score: clamp(score),
    signals,
    note: "Retail chatter on public feeds",
  };
}

export function analystScore(input: {
  rec?: string | null;
  target?: number | null;
  price: number;
  analysts?: number | null;
}): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const rec = (input.rec ?? "").toLowerCase();
  if (rec.includes("strong_buy") || rec === "strongbuy") {
    score += 0.4;
    push(signals, "Street consensus: strong buy", 1);
  } else if (rec === "buy") {
    score += 0.25;
    push(signals, "Street consensus: buy", 1);
  } else if (rec === "hold") push(signals, "Street consensus: hold", 0);
  else if (rec === "underperform") {
    score -= 0.2;
    push(signals, "Street consensus: underperform", -1);
  } else if (rec === "sell") {
    score -= 0.35;
    push(signals, "Street consensus: sell", -1);
  } else push(signals, "No published consensus", 0);

  if (input.target != null && input.price > 0) {
    const up = ((input.target - input.price) / input.price) * 100;
    if (up > 25) {
      score += 0.3;
      push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
    } else if (up > 10) {
      score += 0.18;
      push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
    } else if (up > 0) {
      score += 0.06;
      push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
    } else if (up > -10) {
      score -= 0.06;
      push(signals, `Mean target implies ${up.toFixed(0)}%`, -1);
    } else {
      score -= 0.2;
      push(signals, `Mean target implies ${up.toFixed(0)}%`, -1);
    }
  }
  if ((input.analysts ?? 0) > 20) {
    score += 0.08;
    push(signals, `${input.analysts} analysts covering`, 1);
  } else if ((input.analysts ?? 0) > 8) {
    score += 0.03;
    push(signals, `${input.analysts} analysts covering`, 1);
  }
  return {
    id: "analyst",
    label: "Analysts",
    weight: WEIGHTS.analyst,
    score: clamp(score),
    signals,
    note: "Consensus and distance to the mean target",
  };
}

export function insiderScore(input: { buys: number; sells: number; cluster: boolean }): AgentScore {
  const signals: Signal[] = [];
  let score = 0;
  const { buys, sells, cluster } = input;
  if (buys + sells === 0) {
    push(signals, "No recent open-market insider prints", 0);
  } else {
    const ratio = sells === 0 ? 99 : buys / sells;
    if (ratio === 99 || ratio > 3) {
      score += ratio === 99 ? 0.3 : 0.25;
      push(signals, `${buys} buys vs ${sells} sells`, 1);
    } else if (ratio > 1.5) {
      score += 0.15;
      push(signals, `${buys} buys vs ${sells} sells`, 1);
    } else if (ratio > 0.8) push(signals, `${buys} buys vs ${sells} sells, balanced`, 0);
    else if (ratio > 0.4) {
      score -= 0.15;
      push(signals, `${buys} buys vs ${sells} sells`, -1);
    } else {
      score -= 0.28;
      push(signals, `${buys} buys vs ${sells} sells`, -1);
    }
    if (cluster) {
      score += 0.25;
      push(signals, "Cluster of insider purchases", 1);
    }
  }
  return {
    id: "insider",
    label: "Insiders",
    weight: WEIGHTS.insider,
    score: clamp(score),
    signals,
    note: "Open-market buy and sell counts",
  };
}

export function verdictFrom(combined: number): "STRONG BUY" | "BUY" | "HOLD" | "SELL" | "STRONG SELL" {
  if (combined > 0.35) return "STRONG BUY";
  if (combined > 0.1) return "BUY";
  if (combined > -0.1) return "HOLD";
  if (combined > -0.35) return "SELL";
  return "STRONG SELL";
}

export function combine(agents: AgentScore[]) {
  const combined = agents.reduce((s, a) => s + a.score * a.weight, 0);
  return Math.round(combined * 10000) / 10000;
}

export const SECTOR_ETFS: Record<string, string> = {
  Technology: "XLK",
  "Consumer Cyclical": "XLY",
  "Consumer Defensive": "XLP",
  Healthcare: "XLV",
  "Financial Services": "XLF",
  Financials: "XLF",
  Energy: "XLE",
  Utilities: "XLU",
  "Real Estate": "XLRE",
  "Communication Services": "XLC",
  Industrials: "XLI",
  "Basic Materials": "XLB",
};

export function pctChange(closes: number[], back: number): number {
  if (closes.length <= back) return 0;
  const prev = closes[closes.length - 1 - back];
  const last = closes[closes.length - 1];
  if (!prev) return 0;
  return ((last - prev) / prev) * 100;
}
