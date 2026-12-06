import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  SECTOR_ETFS,
  analystScore,
  combine,
  fundamentalScore,
  insiderScore,
  macroScore,
  newsScore,
  optionsScore,
  pctChange,
  socialScore,
  technicalScore,
  verdictFrom,
  type AgentScore,
  type Bar,
} from "@/lib/score";

const UA = "Mozilla/5.0 (compatible; NineDesk/1.0)";

type CrumbJar = { cookie: string; crumb: string; at: number };
let jar: CrumbJar | null = null;

async function yahooCrumb(): Promise<CrumbJar> {
  if (jar && Date.now() - jar.at < 20 * 60 * 1000) return jar;
  const boot = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA },
    redirect: "manual",
  });
  const set = boot.headers.getSetCookie?.() ?? [];
  const cookie = set.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
  });
  const crumb = (await crumbRes.text()).trim();
  if (!crumb || crumb.includes("<")) throw new Error("Market session could not be opened");
  jar = { cookie, crumb, at: Date.now() };
  return jar;
}

async function chart(symbol: string): Promise<{ bars: Bar[]; meta: Record<string, unknown> }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`No tape for ${symbol}`);
  const body = (await res.json()) as {
    chart?: { result?: Array<{ meta?: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: Array<Record<string, Array<number | null>>> } }>; error?: { description?: string } };
  };
  const row = body.chart?.result?.[0];
  if (!row) throw new Error(body.chart?.error?.description || `Unknown symbol ${symbol}`);
  const q = row.indicators?.quote?.[0] ?? {};
  const closes = q.close ?? [];
  const highs = q.high ?? [];
  const lows = q.low ?? [];
  const vols = q.volume ?? [];
  const bars: Bar[] = [];
  for (let i = 0; i < closes.length; i++) {
    const c = closes[i];
    if (c == null) continue;
    bars.push({
      close: c,
      high: highs[i] ?? c,
      low: lows[i] ?? c,
      volume: vols[i] ?? 0,
    });
  }
  if (bars.length < 30) throw new Error(`Not enough history for ${symbol}`);
  return { bars, meta: row.meta ?? {} };
}

function rawNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "object" && v && "raw" in v && typeof (v as { raw: unknown }).raw === "number") {
    return (v as { raw: number }).raw;
  }
  return null;
}

async function summary(symbol: string) {
  const { cookie, crumb } = await yahooCrumb();
  const modules = [
    "financialData",
    "defaultKeyStatistics",
    "summaryDetail",
    "assetProfile",
    "price",
    "insiderTransactions",
  ].join(",");
  const url = new URL(`https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}`);
  url.searchParams.set("modules", modules);
  url.searchParams.set("crumb", crumb);
  const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: cookie } });
  if (!res.ok) return null;
  const body = (await res.json()) as { quoteSummary?: { result?: Array<Record<string, Record<string, unknown>>> } };
  return body.quoteSummary?.result?.[0] ?? null;
}

async function optionSnap(symbol: string, price: number) {
  try {
    const { cookie, crumb } = await yahooCrumb();
    const url = new URL(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}`);
    url.searchParams.set("crumb", crumb);
    const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: cookie } });
    if (!res.ok) return { putCall: null, ivPct: null };
    const body = (await res.json()) as {
      optionChain?: { result?: Array<{ options?: Array<{ calls?: Array<Record<string, number>>; puts?: Array<Record<string, number>> }> }> };
    };
    const book = body.optionChain?.result?.[0]?.options?.[0];
    if (!book) return { putCall: null, ivPct: null };
    const sum = (rows: Array<Record<string, number>> | undefined, key: string) =>
      (rows ?? []).reduce((s, r) => s + (Number(r[key]) || 0), 0);
    const callVol = sum(book.calls, "volume");
    const putVol = sum(book.puts, "volume");
    const putCall = putVol / (callVol + 1e-9);
    const near = (book.calls ?? []).filter((c) => Math.abs(c.strike - price) < price * 0.05);
    const ivs = near.map((c) => c.impliedVolatility).filter((n) => Number.isFinite(n));
    const ivPct = ivs.length ? (ivs.reduce((a, b) => a + b, 0) / ivs.length) * 100 : null;
    return { putCall: Math.round(putCall * 1000) / 1000, ivPct: ivPct == null ? null : Math.round(ivPct * 10) / 10 };
  } catch {
    return { putCall: null, ivPct: null };
  }
}

async function headlines(symbol: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`,
      { headers: { "User-Agent": UA } },
    );
    if (!res.ok) return [];
    const xml = await res.text();
    const titles = [...xml.matchAll(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g)]
      .map((m) => m[1].replace(/&/g, "&").trim())
      .filter((t) => t && t !== "Yahoo! Finance: RSS");
    return titles.slice(0, 10);
  } catch {
    return [];
  }
}

const BULL_KW = ["moon", "bullish", "calls", "buy", "long", "rally", "squeeze", "breakout", "surge", "beat"];
const BEAR_KW = ["puts", "short", "bearish", "crash", "dump", "sell", "drop", "miss", "tank", "cut"];

async function socialCounts(symbol: string) {
  let bull = 0;
  let bear = 0;
  let posts = 0;
  try {
    const res = await fetch(`https://api.stocktwits.com/api/2/streams/symbol/${encodeURIComponent(symbol)}.json`, {
      headers: { "User-Agent": UA },
    });
    if (res.ok) {
      const body = (await res.json()) as { messages?: Array<{ body?: string; entities?: { sentiment?: { basic?: string } } }> };
      for (const m of body.messages ?? []) {
        posts += 1;
        const tag = m.entities?.sentiment?.basic;
        if (tag === "Bullish") bull += 1;
        else if (tag === "Bearish") bear += 1;
        else {
          const t = (m.body ?? "").toLowerCase();
          bull += BULL_KW.some((k) => t.includes(k)) ? 1 : 0;
          bear += BEAR_KW.some((k) => t.includes(k)) ? 1 : 0;
        }
      }
    }
  } catch {
    /* social is optional */
  }
  return { bull, bear, posts };
}

function monthChg(bars: Bar[]) {
  const closes = bars.map((b) => b.close);
  if (closes.length < 2) return null;
  const back = Math.min(21, closes.length - 1);
  return ((closes[closes.length - 1] - closes[closes.length - 1 - back]) / closes[closes.length - 1 - back]) * 100;
}

async function brief(input: {
  name: string;
  ticker: string;
  verdict: string;
  combined: number;
  agents: AgentScore[];
}): Promise<string | null> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return null;
  const lines = input.agents
    .map((a) => `${a.label} ${(a.score >= 0 ? "+" : "") + a.score.toFixed(2)} (${Math.round(a.weight * 100)}%): ${a.signals[0]?.text ?? "n/a"}`)
    .join("\n");
  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "grok-4.5",
        max_tokens: 220,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You are a markets editor. Write 3 short sentences. Use the scores given; do not invent numbers. No disclaimer boilerplate. No markdown.",
          },
          {
            role: "user",
            content: `${input.name} (${input.ticker}). Desk verdict ${input.verdict}, combined ${input.combined}.\n${lines}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return body.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export type DeskReport = {
  ticker: string;
  name: string;
  sector: string;
  price: number;
  changePct: number;
  high52: number | null;
  low52: number | null;
  beta: number | null;
  pe: number | null;
  target: number | null;
  spark: number[];
  support: number;
  resistance: number;
  agents: AgentScore[];
  combined: number;
  verdict: ReturnType<typeof verdictFrom>;
  headlines: string[];
  briefing: string;
  ranAt: string;
};

const cache = new Map<string, { at: number; report: DeskReport }>();

export const analyzeTicker = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        ticker: z
          .string()
          .trim()
          .min(1)
          .max(12)
          .regex(/^[A-Za-z0-9.^:-]+$/, "Use a ticker like AAPL or BRK-B"),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<DeskReport> => {
    const ticker = data.ticker.toUpperCase().replace(/\./g, "-");
    const hit = cache.get(ticker);
    if (hit && Date.now() - hit.at < 3 * 60 * 1000) return hit.report;

    const [{ bars, meta }, sum, heads, social] = await Promise.all([
      chart(ticker),
      summary(ticker).catch(() => null),
      headlines(ticker),
      socialCounts(ticker),
    ]);

    const price = Number(meta.regularMarketPrice) || bars[bars.length - 1].close;
    const name = String(meta.longName || meta.shortName || ticker);
    const changePct = Number(meta.regularMarketChangePercent) || 0;
    const profile = sum?.assetProfile ?? {};
    const sector = String(profile.sector || "—");
    const detail = sum?.summaryDetail ?? {};
    const stats = sum?.defaultKeyStatistics ?? {};
    const fin = sum?.financialData ?? {};

    const fund = fundamentalScore({
      trailingPE: rawNum(detail.trailingPE),
      forwardPE: rawNum(detail.forwardPE) ?? rawNum(stats.forwardPE) ?? rawNum(fin.forwardPE),
      earningsGrowth: rawNum(fin.earningsGrowth) ?? rawNum(stats.earningsQuarterlyGrowth),
      revenueGrowth: rawNum(fin.revenueGrowth),
      profitMargins: rawNum(fin.profitMargins),
      debtToEquity: rawNum(fin.debtToEquity),
      returnOnEquity: rawNum(fin.returnOnEquity),
      pegRatio: rawNum(stats.pegRatio),
    });

    const tech = technicalScore(bars, price);
    const opt = optionsScore(await optionSnap(ticker, price));

    const closes = bars.map((b) => b.close);
    const weekPct = pctChange(closes, Math.min(5, closes.length - 1));
    const monthPct = pctChange(closes, Math.min(21, closes.length - 1));
    const news = newsScore(heads, weekPct, monthPct);

    const etf = SECTOR_ETFS[sector] ?? null;
    const [spy, vix, sec] = await Promise.all([
      chart("SPY").catch(() => null),
      chart("^VIX").catch(() => null),
      etf ? chart(etf).catch(() => null) : Promise.resolve(null),
    ]);
    const macro = macroScore({
      spyChg: spy ? monthChg(spy.bars) : null,
      vix: vix ? vix.bars[vix.bars.length - 1].close : null,
      sectorChg: sec ? monthChg(sec.bars) : null,
      stockChg: monthPct,
      sectorEtf: etf,
    });

    const socialAgent = socialScore(social.bull, social.bear, social.posts);

    const rec = String(fin.recommendationKey || "");
    const analyst = analystScore({
      rec,
      target: rawNum(fin.targetMeanPrice),
      price,
      analysts: rawNum(fin.numberOfAnalystOpinions),
    });

    const tx = (sum?.insiderTransactions as { transactions?: Array<{ transactionText?: string; shares?: { raw?: number } }> } | undefined)
      ?.transactions;
    let buys = 0;
    let sells = 0;
    for (const t of tx ?? []) {
      const label = String(t.transactionText || "").toLowerCase();
      if (label.includes("purchase") || label.includes("buy")) buys += 1;
      else if (label.includes("sale") || label.includes("sell")) sells += 1;
    }
    const insider = insiderScore({ buys, sells, cluster: buys >= 3 });

    const agents = [tech, news, insider, fund, opt, macro, socialAgent, analyst];
    const combined = combine(agents);
    const verdict = verdictFrom(combined);
    const tail = closes.slice(-20);
    const support = Math.min(...tail);
    const resistance = Math.max(...tail);

    const written = await brief({ name, ticker, verdict, combined, agents });
    const briefing =
      written ??
      `${name} screens as ${verdict.toLowerCase()} with a combined score of ${combined >= 0 ? "+" : ""}${combined.toFixed(2)}. ` +
        agents
          .slice()
          .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
          .slice(0, 2)
          .map((a) => `${a.label} is the louder input (${a.score >= 0 ? "+" : ""}${a.score.toFixed(2)}): ${a.signals[0]?.text ?? "no signal"}.`)
          .join(" ");

    const report: DeskReport = {
      ticker,
      name,
      sector,
      price: Math.round(price * 100) / 100,
      changePct: Math.round(changePct * 100) / 100,
      high52: rawNum(meta.fiftyTwoWeekHigh) ?? rawNum(detail.fiftyTwoWeekHigh),
      low52: rawNum(meta.fiftyTwoWeekLow) ?? rawNum(detail.fiftyTwoWeekLow),
      beta: rawNum(detail.beta) ?? rawNum(stats.beta),
      pe: rawNum(detail.trailingPE),
      target: rawNum(fin.targetMeanPrice),
      spark: closes.slice(-90).map((n) => Math.round(n * 100) / 100),
      support: Math.round(support * 100) / 100,
      resistance: Math.round(resistance * 100) / 100,
      agents,
      combined,
      verdict,
      headlines: heads.slice(0, 6),
      briefing,
      ranAt: new Date().toISOString(),
    };
    cache.set(ticker, { at: Date.now(), report });
    return report;
  });
