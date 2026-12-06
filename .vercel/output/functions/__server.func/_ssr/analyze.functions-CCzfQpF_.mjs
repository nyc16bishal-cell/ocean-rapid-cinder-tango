import { n as TSS_SERVER_FUNCTION, t as createServerFn } from "./ssr.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/analyze.functions-CCzfQpF_.js
var createServerRpc = (serverFnMeta, splitImportFn) => {
	const url = "/_serverFn/" + serverFnMeta.id;
	return Object.assign(splitImportFn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var WEIGHTS = {
	technical: .2,
	news: .15,
	insider: .15,
	fundamental: .15,
	options: .15,
	macro: .1,
	social: .05,
	analyst: .05
};
function clamp(v) {
	return Math.round(Math.max(-1, Math.min(1, v)) * 1e4) / 1e4;
}
function push(signals, text, delta) {
	signals.push({
		text,
		tone: delta > 0 ? "up" : delta < 0 ? "down" : "flat"
	});
}
function rsi(closes, period = 14) {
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
function ema(values, span) {
	const k = 2 / (span + 1);
	const out = [];
	let prev = values[0] ?? 0;
	for (const v of values) {
		prev = v * k + prev * (1 - k);
		out.push(prev);
	}
	return out;
}
function sma(values, n) {
	if (values.length < n) return null;
	let s = 0;
	for (let i = values.length - n; i < values.length; i++) s += values[i];
	return s / n;
}
function technicalScore(bars, price) {
	const closes = bars.map((b) => b.close);
	const signals = [];
	let score = 0;
	const r = rsi(closes);
	if (r < 25) {
		score += .28;
		push(signals, `RSI ${r} deeply oversold`, 1);
	} else if (r < 35) {
		score += .16;
		push(signals, `RSI ${r} oversold`, 1);
	} else if (r < 45) {
		score += .05;
		push(signals, `RSI ${r} slightly weak`, 1);
	} else if (r > 75) {
		score -= .28;
		push(signals, `RSI ${r} deeply overbought`, -1);
	} else if (r > 65) {
		score -= .14;
		push(signals, `RSI ${r} overbought`, -1);
	} else if (r > 55) {
		score -= .05;
		push(signals, `RSI ${r} extended`, -1);
	} else push(signals, `RSI ${r} neutral`, 0);
	const e12 = ema(closes, 12);
	const e26 = ema(closes, 26);
	const macd = e12.map((v, i) => v - e26[i]);
	const sig = ema(macd, 9);
	const hist = macd[macd.length - 1] - sig[sig.length - 1];
	const prev = macd[macd.length - 2] - sig[sig.length - 2];
	if (hist > 0 && prev <= 0) {
		score += .22;
		push(signals, "MACD bullish crossover", 1);
	} else if (hist < 0 && prev >= 0) {
		score -= .22;
		push(signals, "MACD bearish crossover", -1);
	} else if (hist > 0) {
		score += .09;
		push(signals, `MACD histogram ${hist.toFixed(2)} positive`, 1);
	} else if (hist < 0) {
		score -= .09;
		push(signals, `MACD histogram ${hist.toFixed(2)} negative`, -1);
	}
	const s20 = sma(closes, 20);
	const s50 = sma(closes, 50);
	if (s20 != null) {
		if (price > s20) {
			score += .09;
			push(signals, "Price above 20-day average", 1);
		} else {
			score -= .09;
			push(signals, "Price below 20-day average", -1);
		}
	}
	if (s50 != null) {
		if (price > s50) {
			score += .07;
			push(signals, "Price above 50-day average", 1);
		} else {
			score -= .07;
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
		if (pctB < .1) {
			score += .11;
			push(signals, "Price near lower Bollinger band", 1);
		} else if (pctB > .9) {
			score -= .11;
			push(signals, "Price near upper Bollinger band", -1);
		}
	}
	const week = closes.length >= 6 ? (price - closes[closes.length - 6]) / closes[closes.length - 6] * 100 : 0;
	if (week > 3) {
		score += .07;
		push(signals, `One-week momentum +${week.toFixed(1)}%`, 1);
	} else if (week < -3) {
		score -= .07;
		push(signals, `One-week momentum ${week.toFixed(1)}%`, -1);
	}
	const vols = bars.map((b) => b.volume);
	const vAvg = sma(vols, 20);
	const lastV = vols[vols.length - 1] ?? 0;
	if (vAvg && lastV > vAvg * 1.5) {
		const day = closes.length >= 2 ? price - closes[closes.length - 2] : 0;
		if (day > 0) {
			score += .05;
			push(signals, "Heavy volume on an up day", 1);
		} else if (day < 0) {
			score -= .05;
			push(signals, "Heavy volume on a down day", -1);
		}
	}
	return {
		id: "technical",
		label: "Technical",
		weight: WEIGHTS.technical,
		score: clamp(score),
		signals,
		note: "RSI, MACD, moving averages, bands, volume"
	};
}
function fundamentalScore(f) {
	const signals = [];
	let score = 0;
	const pe = f.trailingPE;
	if (pe != null && Number.isFinite(pe)) {
		if (pe < 10) {
			score += .3;
			push(signals, `P/E ${pe.toFixed(1)} deeply cheap`, 1);
		} else if (pe < 18) {
			score += .18;
			push(signals, `P/E ${pe.toFixed(1)} fair`, 1);
		} else if (pe < 30) {
			score += .05;
			push(signals, `P/E ${pe.toFixed(1)} slightly elevated`, 1);
		} else if (pe < 50) {
			score -= .12;
			push(signals, `P/E ${pe.toFixed(1)} elevated`, -1);
		} else {
			score -= .25;
			push(signals, `P/E ${pe.toFixed(1)} expensive`, -1);
		}
	}
	if (f.forwardPE != null && pe != null) {
		if (f.forwardPE < pe) {
			score += .1;
			push(signals, "Forward P/E below trailing — earnings expected to grow", 1);
		} else {
			score -= .05;
			push(signals, "Forward P/E above trailing — earnings expected to slip", -1);
		}
	}
	const eg = f.earningsGrowth != null ? f.earningsGrowth * 100 : null;
	if (eg != null) {
		if (eg > 25) {
			score += .2;
			push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
		} else if (eg > 10) {
			score += .12;
			push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
		} else if (eg > 0) {
			score += .04;
			push(signals, `EPS growth ${eg.toFixed(0)}%`, 1);
		} else if (eg > -10) {
			score -= .08;
			push(signals, `EPS growth ${eg.toFixed(0)}%`, -1);
		} else {
			score -= .18;
			push(signals, `EPS growth ${eg.toFixed(0)}%`, -1);
		}
	}
	const rg = f.revenueGrowth != null ? f.revenueGrowth * 100 : null;
	if (rg != null) {
		if (rg > 20) {
			score += .15;
			push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
		} else if (rg > 8) {
			score += .08;
			push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
		} else if (rg > 0) {
			score += .02;
			push(signals, `Revenue growth ${rg.toFixed(0)}%`, 1);
		} else {
			score -= .1;
			push(signals, `Revenue ${rg.toFixed(0)}%`, -1);
		}
	}
	const pm = f.profitMargins != null ? f.profitMargins * 100 : null;
	if (pm != null) {
		if (pm > 25) {
			score += .12;
			push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
		} else if (pm > 15) {
			score += .06;
			push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
		} else if (pm > 5) {
			score += .02;
			push(signals, `Profit margin ${pm.toFixed(0)}%`, 1);
		} else {
			score -= .08;
			push(signals, `Profit margin ${pm.toFixed(0)}%`, -1);
		}
	}
	if (f.debtToEquity != null) {
		const de = f.debtToEquity;
		if (de < 30) {
			score += .08;
			push(signals, `Debt/equity ${de.toFixed(0)} light`, 1);
		} else if (de < 100) {
			score += .02;
			push(signals, `Debt/equity ${de.toFixed(0)} moderate`, 1);
		} else if (de < 200) {
			score -= .06;
			push(signals, `Debt/equity ${de.toFixed(0)} high`, -1);
		} else {
			score -= .15;
			push(signals, `Debt/equity ${de.toFixed(0)} heavy`, -1);
		}
	}
	if (f.returnOnEquity != null) {
		const roe = f.returnOnEquity * 100;
		if (roe > 20) {
			score += .1;
			push(signals, `ROE ${roe.toFixed(0)}%`, 1);
		} else if (roe > 10) {
			score += .05;
			push(signals, `ROE ${roe.toFixed(0)}%`, 1);
		} else if (roe < 0) {
			score -= .1;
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
		note: "Valuation, growth, margins, leverage"
	};
}
function optionsScore(o) {
	const signals = [];
	let score = 0;
	const pc = o.putCall;
	if (pc == null) push(signals, "No listed options", 0);
	else if (pc < .5) {
		score += .3;
		push(signals, `Put/call ${pc.toFixed(2)} very call-heavy`, 1);
	} else if (pc < .7) {
		score += .18;
		push(signals, `Put/call ${pc.toFixed(2)} bullish`, 1);
	} else if (pc < .9) {
		score += .06;
		push(signals, `Put/call ${pc.toFixed(2)} slightly bullish`, 1);
	} else if (pc < 1.2) {
		score -= .05;
		push(signals, `Put/call ${pc.toFixed(2)} slightly bearish`, -1);
	} else if (pc < 1.5) {
		score -= .18;
		push(signals, `Put/call ${pc.toFixed(2)} bearish`, -1);
	} else {
		score -= .3;
		push(signals, `Put/call ${pc.toFixed(2)} very put-heavy`, -1);
	}
	const iv = o.ivPct;
	if (iv != null) {
		if (iv < 20) {
			score += .08;
			push(signals, `Implied vol ${iv.toFixed(0)}% calm`, 1);
		} else if (iv < 35) {
			score += .02;
			push(signals, `Implied vol ${iv.toFixed(0)}% normal`, 1);
		} else if (iv < 60) {
			score -= .08;
			push(signals, `Implied vol ${iv.toFixed(0)}% elevated`, -1);
		} else {
			score -= .18;
			push(signals, `Implied vol ${iv.toFixed(0)}% fearful`, -1);
		}
	}
	return {
		id: "options",
		label: "Options",
		weight: WEIGHTS.options,
		score: clamp(score),
		signals,
		note: "Near-term put/call and implied volatility"
	};
}
function macroScore(input) {
	const signals = [];
	let score = 0;
	const spy = input.spyChg;
	if (spy == null) push(signals, "Market tape unavailable", 0);
	else if (spy > 3) {
		score += .2;
		push(signals, `S&P 500 +${spy.toFixed(1)}% over the month`, 1);
	} else if (spy > 1) {
		score += .1;
		push(signals, `S&P 500 +${spy.toFixed(1)}% over the month`, 1);
	} else if (spy < -3) {
		score -= .2;
		push(signals, `S&P 500 ${spy.toFixed(1)}% over the month`, -1);
	} else if (spy < -1) {
		score -= .1;
		push(signals, `S&P 500 ${spy.toFixed(1)}% over the month`, -1);
	} else push(signals, `S&P 500 ${spy.toFixed(1)}% sideways`, 0);
	const vix = input.vix;
	if (vix != null) {
		if (vix < 15) {
			score += .15;
			push(signals, `VIX ${vix.toFixed(1)} low fear`, 1);
		} else if (vix < 20) {
			score += .07;
			push(signals, `VIX ${vix.toFixed(1)} calm`, 1);
		} else if (vix < 30) {
			score -= .07;
			push(signals, `VIX ${vix.toFixed(1)} uneasy`, -1);
		} else if (vix < 40) {
			score -= .18;
			push(signals, `VIX ${vix.toFixed(1)} high fear`, -1);
		} else {
			score -= .3;
			push(signals, `VIX ${vix.toFixed(1)} extreme fear`, -1);
		}
	}
	if (input.sectorChg != null && input.sectorEtf) {
		const c = input.sectorChg;
		if (c > 2) {
			score += .15;
			push(signals, `Sector ${input.sectorEtf} +${c.toFixed(1)}%`, 1);
		} else if (c < -2) {
			score -= .15;
			push(signals, `Sector ${input.sectorEtf} ${c.toFixed(1)}%`, -1);
		} else push(signals, `Sector ${input.sectorEtf} ${c.toFixed(1)}% flat`, 0);
		if (input.stockChg != null) {
			const rel = input.stockChg - c;
			if (rel > 5) {
				score += .15;
				push(signals, `Outrunning the sector by ${rel.toFixed(1)} pts`, 1);
			} else if (rel < -5) {
				score -= .15;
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
		note: "Index, volatility, and sector tape"
	};
}
var BULL = [
	"upgrade",
	"beat",
	"surge",
	"rally",
	"record",
	"strong",
	"growth",
	"outperform",
	"breakthrough",
	"raised"
];
var BEAR = [
	"downgrade",
	"miss",
	"fall",
	"drop",
	"weak",
	"loss",
	"concern",
	"risk",
	"warning",
	"cut",
	"underperform",
	"recall"
];
function newsScore(headlines, weekPct, monthPct) {
	const signals = [];
	let score = 0;
	if (weekPct > 4) score += .2;
	else if (weekPct > 2) score += .1;
	else if (weekPct < -4) score -= .2;
	else if (weekPct < -2) score -= .1;
	if (monthPct > 8) score += .15;
	else if (monthPct > 4) score += .08;
	else if (monthPct < -8) score -= .15;
	else if (monthPct < -4) score -= .08;
	push(signals, `Tape context: week ${weekPct.toFixed(1)}%, month ${monthPct.toFixed(1)}%`, weekPct + monthPct);
	let hits = 0;
	for (const h of headlines.slice(0, 12)) {
		const t = h.toLowerCase();
		const b = BULL.filter((k) => t.includes(k)).length;
		const s = BEAR.filter((k) => t.includes(k)).length;
		score += (b - s) * .04;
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
		note: "Headline tone plus recent price drift"
	};
}
function socialScore(bull, bear, posts) {
	const signals = [];
	let score = 0;
	const total = bull + bear;
	if (total <= 0) push(signals, posts ? `${posts} posts, no clear lean` : "Social feeds quiet or blocked", 0);
	else {
		const ratio = bull / total;
		if (ratio > .75) {
			score += .35;
			push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
		} else if (ratio > .6) {
			score += .18;
			push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
		} else if (ratio > .45) {
			score += .04;
			push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, 1);
		} else if (ratio > .35) {
			score -= .1;
			push(signals, `Bullish share ${(ratio * 100).toFixed(0)}%`, -1);
		} else {
			score -= .25;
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
		note: "Retail chatter on public feeds"
	};
}
function analystScore(input) {
	const signals = [];
	let score = 0;
	const rec = (input.rec ?? "").toLowerCase();
	if (rec.includes("strong_buy") || rec === "strongbuy") {
		score += .4;
		push(signals, "Street consensus: strong buy", 1);
	} else if (rec === "buy") {
		score += .25;
		push(signals, "Street consensus: buy", 1);
	} else if (rec === "hold") push(signals, "Street consensus: hold", 0);
	else if (rec === "underperform") {
		score -= .2;
		push(signals, "Street consensus: underperform", -1);
	} else if (rec === "sell") {
		score -= .35;
		push(signals, "Street consensus: sell", -1);
	} else push(signals, "No published consensus", 0);
	if (input.target != null && input.price > 0) {
		const up = (input.target - input.price) / input.price * 100;
		if (up > 25) {
			score += .3;
			push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
		} else if (up > 10) {
			score += .18;
			push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
		} else if (up > 0) {
			score += .06;
			push(signals, `Mean target implies +${up.toFixed(0)}%`, 1);
		} else if (up > -10) {
			score -= .06;
			push(signals, `Mean target implies ${up.toFixed(0)}%`, -1);
		} else {
			score -= .2;
			push(signals, `Mean target implies ${up.toFixed(0)}%`, -1);
		}
	}
	if ((input.analysts ?? 0) > 20) {
		score += .08;
		push(signals, `${input.analysts} analysts covering`, 1);
	} else if ((input.analysts ?? 0) > 8) {
		score += .03;
		push(signals, `${input.analysts} analysts covering`, 1);
	}
	return {
		id: "analyst",
		label: "Analysts",
		weight: WEIGHTS.analyst,
		score: clamp(score),
		signals,
		note: "Consensus and distance to the mean target"
	};
}
function insiderScore(input) {
	const signals = [];
	let score = 0;
	const { buys, sells, cluster } = input;
	if (buys + sells === 0) push(signals, "No recent open-market insider prints", 0);
	else {
		const ratio = sells === 0 ? 99 : buys / sells;
		if (ratio === 99 || ratio > 3) {
			score += ratio === 99 ? .3 : .25;
			push(signals, `${buys} buys vs ${sells} sells`, 1);
		} else if (ratio > 1.5) {
			score += .15;
			push(signals, `${buys} buys vs ${sells} sells`, 1);
		} else if (ratio > .8) push(signals, `${buys} buys vs ${sells} sells, balanced`, 0);
		else if (ratio > .4) {
			score -= .15;
			push(signals, `${buys} buys vs ${sells} sells`, -1);
		} else {
			score -= .28;
			push(signals, `${buys} buys vs ${sells} sells`, -1);
		}
		if (cluster) {
			score += .25;
			push(signals, "Cluster of insider purchases", 1);
		}
	}
	return {
		id: "insider",
		label: "Insiders",
		weight: WEIGHTS.insider,
		score: clamp(score),
		signals,
		note: "Open-market buy and sell counts"
	};
}
function verdictFrom(combined) {
	if (combined > .35) return "STRONG BUY";
	if (combined > .1) return "BUY";
	if (combined > -.1) return "HOLD";
	if (combined > -.35) return "SELL";
	return "STRONG SELL";
}
function combine(agents) {
	const combined = agents.reduce((s, a) => s + a.score * a.weight, 0);
	return Math.round(combined * 1e4) / 1e4;
}
var SECTOR_ETFS = {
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
	"Basic Materials": "XLB"
};
function pctChange(closes, back) {
	if (closes.length <= back) return 0;
	const prev = closes[closes.length - 1 - back];
	const last = closes[closes.length - 1];
	if (!prev) return 0;
	return (last - prev) / prev * 100;
}
var UA = "Mozilla/5.0 (compatible; NineDesk/1.0)";
var jar = null;
async function yahooCrumb() {
	if (jar && Date.now() - jar.at < 12e5) return jar;
	const cookie = ((await fetch("https://fc.yahoo.com", {
		headers: { "User-Agent": UA },
		redirect: "manual"
	})).headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).filter(Boolean).join("; ");
	const crumb = (await (await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", { headers: {
		"User-Agent": UA,
		Cookie: cookie
	} })).text()).trim();
	if (!crumb || crumb.includes("<")) throw new Error("Market session could not be opened");
	jar = {
		cookie,
		crumb,
		at: Date.now()
	};
	return jar;
}
async function chart(symbol) {
	const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
	const res = await fetch(url, { headers: { "User-Agent": UA } });
	if (!res.ok) throw new Error(`No tape for ${symbol}`);
	const body = await res.json();
	const row = body.chart?.result?.[0];
	if (!row) throw new Error(body.chart?.error?.description || `Unknown symbol ${symbol}`);
	const q = row.indicators?.quote?.[0] ?? {};
	const closes = q.close ?? [];
	const highs = q.high ?? [];
	const lows = q.low ?? [];
	const vols = q.volume ?? [];
	const bars = [];
	for (let i = 0; i < closes.length; i++) {
		const c = closes[i];
		if (c == null) continue;
		bars.push({
			close: c,
			high: highs[i] ?? c,
			low: lows[i] ?? c,
			volume: vols[i] ?? 0
		});
	}
	if (bars.length < 30) throw new Error(`Not enough history for ${symbol}`);
	return {
		bars,
		meta: row.meta ?? {}
	};
}
function rawNum(v) {
	if (v == null) return null;
	if (typeof v === "number" && Number.isFinite(v)) return v;
	if (typeof v === "object" && v && "raw" in v && typeof v.raw === "number") return v.raw;
	return null;
}
async function summary(symbol) {
	const { cookie, crumb } = await yahooCrumb();
	const modules = [
		"financialData",
		"defaultKeyStatistics",
		"summaryDetail",
		"assetProfile",
		"price",
		"insiderTransactions"
	].join(",");
	const url = new URL(`https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}`);
	url.searchParams.set("modules", modules);
	url.searchParams.set("crumb", crumb);
	const res = await fetch(url, { headers: {
		"User-Agent": UA,
		Cookie: cookie
	} });
	if (!res.ok) return null;
	return (await res.json()).quoteSummary?.result?.[0] ?? null;
}
async function optionSnap(symbol, price) {
	try {
		const { cookie, crumb } = await yahooCrumb();
		const url = new URL(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}`);
		url.searchParams.set("crumb", crumb);
		const res = await fetch(url, { headers: {
			"User-Agent": UA,
			Cookie: cookie
		} });
		if (!res.ok) return {
			putCall: null,
			ivPct: null
		};
		const book = (await res.json()).optionChain?.result?.[0]?.options?.[0];
		if (!book) return {
			putCall: null,
			ivPct: null
		};
		const sum = (rows, key) => (rows ?? []).reduce((s, r) => s + (Number(r[key]) || 0), 0);
		const callVol = sum(book.calls, "volume");
		const putCall = sum(book.puts, "volume") / (callVol + 1e-9);
		const ivs = (book.calls ?? []).filter((c) => Math.abs(c.strike - price) < price * .05).map((c) => c.impliedVolatility).filter((n) => Number.isFinite(n));
		const ivPct = ivs.length ? ivs.reduce((a, b) => a + b, 0) / ivs.length * 100 : null;
		return {
			putCall: Math.round(putCall * 1e3) / 1e3,
			ivPct: ivPct == null ? null : Math.round(ivPct * 10) / 10
		};
	} catch {
		return {
			putCall: null,
			ivPct: null
		};
	}
}
async function headlines(symbol) {
	try {
		const res = await fetch(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`, { headers: { "User-Agent": UA } });
		if (!res.ok) return [];
		return [...(await res.text()).matchAll(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g)].map((m) => m[1].replace(/&/g, "&").trim()).filter((t) => t && t !== "Yahoo! Finance: RSS").slice(0, 10);
	} catch {
		return [];
	}
}
var BULL_KW = [
	"moon",
	"bullish",
	"calls",
	"buy",
	"long",
	"rally",
	"squeeze",
	"breakout",
	"surge",
	"beat"
];
var BEAR_KW = [
	"puts",
	"short",
	"bearish",
	"crash",
	"dump",
	"sell",
	"drop",
	"miss",
	"tank",
	"cut"
];
async function socialCounts(symbol) {
	let bull = 0;
	let bear = 0;
	let posts = 0;
	try {
		const res = await fetch(`https://api.stocktwits.com/api/2/streams/symbol/${encodeURIComponent(symbol)}.json`, { headers: { "User-Agent": UA } });
		if (res.ok) {
			const body = await res.json();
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
	} catch {}
	return {
		bull,
		bear,
		posts
	};
}
function monthChg(bars) {
	const closes = bars.map((b) => b.close);
	if (closes.length < 2) return null;
	const back = Math.min(21, closes.length - 1);
	return (closes[closes.length - 1] - closes[closes.length - 1 - back]) / closes[closes.length - 1 - back] * 100;
}
async function brief(input) {
	const apiKey = process.env.XAI_API_KEY;
	if (!apiKey) return null;
	const lines = input.agents.map((a) => `${a.label} ${(a.score >= 0 ? "+" : "") + a.score.toFixed(2)} (${Math.round(a.weight * 100)}%): ${a.signals[0]?.text ?? "n/a"}`).join("\n");
	try {
		const res = await fetch("https://api.x.ai/v1/chat/completions", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${apiKey}`
			},
			body: JSON.stringify({
				model: "grok-4.5",
				max_tokens: 220,
				temperature: .2,
				messages: [{
					role: "system",
					content: "You are a markets editor. Write 3 short sentences. Use the scores given; do not invent numbers. No disclaimer boilerplate. No markdown."
				}, {
					role: "user",
					content: `${input.name} (${input.ticker}). Desk verdict ${input.verdict}, combined ${input.combined}.\n${lines}`
				}]
			})
		});
		if (!res.ok) return null;
		return (await res.json()).choices?.[0]?.message?.content?.trim() || null;
	} catch {
		return null;
	}
}
var cache = /* @__PURE__ */ new Map();
var analyzeTicker_createServerFn_handler = createServerRpc({
	id: "8615512880276826adf453791eaa362b3d4539016fc7ce980a48a0693c134958",
	name: "analyzeTicker",
	filename: "src/lib/analyze.functions.ts"
}, (opts) => analyzeTicker.__executeServer(opts));
var analyzeTicker = createServerFn({ method: "POST" }).validator((input) => object({ ticker: string().trim().min(1).max(12).regex(/^[A-Za-z0-9.^:-]+$/, "Use a ticker like AAPL or BRK-B") }).parse(input)).handler(analyzeTicker_createServerFn_handler, async ({ data }) => {
	const ticker = data.ticker.toUpperCase().replace(/\./g, "-");
	const hit = cache.get(ticker);
	if (hit && Date.now() - hit.at < 18e4) return hit.report;
	const [{ bars, meta }, sum, heads, social] = await Promise.all([
		chart(ticker),
		summary(ticker).catch(() => null),
		headlines(ticker),
		socialCounts(ticker)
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
		pegRatio: rawNum(stats.pegRatio)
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
		etf ? chart(etf).catch(() => null) : Promise.resolve(null)
	]);
	const macro = macroScore({
		spyChg: spy ? monthChg(spy.bars) : null,
		vix: vix ? vix.bars[vix.bars.length - 1].close : null,
		sectorChg: sec ? monthChg(sec.bars) : null,
		stockChg: monthPct,
		sectorEtf: etf
	});
	const socialAgent = socialScore(social.bull, social.bear, social.posts);
	const analyst = analystScore({
		rec: String(fin.recommendationKey || ""),
		target: rawNum(fin.targetMeanPrice),
		price,
		analysts: rawNum(fin.numberOfAnalystOpinions)
	});
	const tx = (sum?.insiderTransactions)?.transactions;
	let buys = 0;
	let sells = 0;
	for (const t of tx ?? []) {
		const label = String(t.transactionText || "").toLowerCase();
		if (label.includes("purchase") || label.includes("buy")) buys += 1;
		else if (label.includes("sale") || label.includes("sell")) sells += 1;
	}
	const agents = [
		tech,
		news,
		insiderScore({
			buys,
			sells,
			cluster: buys >= 3
		}),
		fund,
		opt,
		macro,
		socialAgent,
		analyst
	];
	const combined = combine(agents);
	const verdict = verdictFrom(combined);
	const tail = closes.slice(-20);
	const support = Math.min(...tail);
	const resistance = Math.max(...tail);
	const briefing = await brief({
		name,
		ticker,
		verdict,
		combined,
		agents
	}) ?? `${name} screens as ${verdict.toLowerCase()} with a combined score of ${combined >= 0 ? "+" : ""}${combined.toFixed(2)}. ` + agents.slice().sort((a, b) => Math.abs(b.score) - Math.abs(a.score)).slice(0, 2).map((a) => `${a.label} is the louder input (${a.score >= 0 ? "+" : ""}${a.score.toFixed(2)}): ${a.signals[0]?.text ?? "no signal"}.`).join(" ");
	const report = {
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
		ranAt: (/* @__PURE__ */ new Date()).toISOString()
	};
	cache.set(ticker, {
		at: Date.now(),
		report
	});
	return report;
});
//#endregion
export { analyzeTicker_createServerFn_handler };
