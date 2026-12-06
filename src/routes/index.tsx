import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type FormEvent } from "react";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";
import { analyzeTicker, type DeskReport } from "@/lib/analyze.functions";
import type { AgentScore } from "@/lib/score";

export const Route = createFileRoute("/")({ component: Home });

const STAGES = [
  "Pulling the tape",
  "Reading fundamentals",
  "Weighing options and the sector",
  "Folding the eight scores",
];

function toneClass(n: number) {
  if (n > 0.08) return "text-up";
  if (n < -0.08) return "text-down";
  return "text-hold";
}

function fmt(n: number, digits = 2) {
  const sign = n > 0 ? "+" : "";
  return sign + n.toFixed(digits);
}

function Home() {
  const run = useServerFn(analyzeTicker);
  const [ticker, setTicker] = useState("AAPL");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<DeskReport | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const symbol = ticker.trim();
    if (!symbol || busy) return;
    setBusy(true);
    setError(null);
    setStage(0);
    const timers = STAGES.map((_, i) => window.setTimeout(() => setStage(i), i * 700));
    try {
      const next = await run({ data: { ticker: symbol } });
      setReport(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The desk could not finish that symbol.");
    } finally {
      timers.forEach((id) => window.clearTimeout(id));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 pb-16 pt-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-lime uppercase">Nine desk</p>
          <h1 className="mt-2 font-serif text-4xl leading-none text-paper sm:text-5xl">Eight scores. One verdict.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-mist">
            Type a ticker. The same scoring rules from the Colab analyzer run here against live prices, options, headlines, and the street — no notebook to keep open.
          </p>
        </div>
        <form onSubmit={onSubmit} className="flex w-full gap-2 sm:w-auto">
          <label className="sr-only" htmlFor="ticker">
            Ticker
          </label>
          <input
            id="ticker"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            placeholder="AAPL"
            className="h-12 min-w-0 flex-1 rounded-full border border-line bg-panel px-5 font-mono text-base tracking-wide text-paper outline-none placeholder:text-mist focus:border-lime sm:w-40 sm:flex-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-12 shrink-0 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-60"
          >
            {busy ? "Scoring" : "Score"}
          </button>
        </form>
      </header>

      {busy && (
        <ol className="mt-8 grid gap-2 sm:grid-cols-4" aria-live="polite">
          {STAGES.map((label, i) => (
            <li
              key={label}
              className={`rounded-2xl border px-4 py-3 text-sm ${i <= stage ? "border-lime bg-panel text-paper" : "border-line bg-ink text-mist"}`}
            >
              <span className="font-mono text-xs text-lime">0{i + 1}</span>
              <p className="mt-1">{label}</p>
            </li>
          ))}
        </ol>
      )}

      {error && (
        <p className="mt-8 rounded-card border border-down/40 bg-panel px-4 py-3 text-sm text-down" role="alert">
          {error}
        </p>
      )}

      {!report && !busy && !error && (
        <p className="mt-16 max-w-md font-serif text-2xl leading-snug text-mist">
          Try AAPL, MSFT, NVDA, or any US symbol. Scores refresh from the tape, not from a saved notebook run.
        </p>
      )}

      {report && <Report report={report} />}
    </main>
  );
}

function Report({ report }: { report: DeskReport }) {
  const spark = useMemo(() => report.spark.map((v, i) => ({ i, v })), [report.spark]);
  const up = report.changePct >= 0;
  return (
    <section className="mt-8 space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-card border border-line bg-panel p-5 sm:p-7 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs tracking-widest text-mist">{report.ticker}</p>
              <h2 className="mt-1 font-serif text-3xl text-paper sm:text-4xl">{report.name}</h2>
              <p className="mt-1 text-sm text-mist">{report.sector}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-3xl text-paper">${report.price.toFixed(2)}</p>
              <p className={`font-mono text-sm ${up ? "text-up" : "text-down"}`}>{fmt(report.changePct)}% today</p>
            </div>
          </div>
          <div className="mt-4 h-28">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spark}>
                <YAxis domain={["dataMin", "dataMax"]} hide />
                <Area type="monotone" dataKey="v" stroke="var(--color-lime)" fill="var(--color-lime)" fillOpacity={0.12} strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Stat k="20-day low" v={`$${report.support.toFixed(2)}`} />
            <Stat k="20-day high" v={`$${report.resistance.toFixed(2)}`} />
            <Stat k="52-week" v={report.low52 && report.high52 ? `$${report.low52.toFixed(0)}–$${report.high52.toFixed(0)}` : "—"} />
            <Stat k="P/E" v={report.pe ? report.pe.toFixed(1) : "—"} />
          </dl>
        </article>

        <article className="flex flex-col justify-between rounded-card border border-line bg-panel-2 p-5 sm:p-7">
          <div>
            <p className="font-mono text-xs tracking-widest text-mist">Combined</p>
            <p className={`mt-2 font-serif text-5xl ${toneClass(report.combined)}`}>{report.verdict}</p>
            <p className="mt-2 font-mono text-lg text-paper">{fmt(report.combined, 4)}</p>
          </div>
          <p className="mt-6 text-sm leading-relaxed text-paper">{report.briefing}</p>
          <p className="mt-4 font-mono text-xs text-mist">
            Weights: tech 20 · news 15 · insider 15 · fund 15 · options 15 · macro 10 · social 5 · analysts 5
          </p>
        </article>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {report.agents.map((agent) => (
          <AgentCard key={agent.id} agent={agent} />
        ))}
      </ul>

      {report.headlines.length > 0 && (
        <article className="rounded-card border border-line bg-panel p-5">
          <h3 className="font-mono text-xs tracking-widest text-mist uppercase">Headlines in the score</h3>
          <ul className="mt-3 space-y-2">
            {report.headlines.map((h) => (
              <li key={h} className="text-sm leading-snug text-paper">
                {h}
              </li>
            ))}
          </ul>
        </article>
      )}
      <p className="text-xs text-mist">Educational read of public market data. Not a recommendation to buy or sell.</p>
    </section>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-mist">{k}</dt>
      <dd className="font-mono text-paper">{v}</dd>
    </div>
  );
}

function AgentCard({ agent }: { agent: AgentScore }) {
  const width = Math.min(100, Math.abs(agent.score) * 100);
  const positive = agent.score >= 0;
  return (
    <li className="rounded-card border border-line bg-panel p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-base text-paper">{agent.label}</h3>
          <p className="text-xs text-mist">{agent.note}</p>
        </div>
        <p className={`font-mono text-lg ${toneClass(agent.score)}`}>{fmt(agent.score)}</p>
      </div>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-ink">
        <span className="absolute top-0 left-1/2 h-full w-px bg-line" />
        <span
          className={`absolute top-0 h-full ${positive ? "bg-up" : "bg-down"}`}
          style={{
            width: `${width / 2}%`,
            left: positive ? "50%" : `${50 - width / 2}%`,
          }}
        />
      </div>
      <p className="mt-2 font-mono text-xs text-mist">
        weight {Math.round(agent.weight * 100)}% · contribution {fmt(agent.score * agent.weight, 3)}
      </p>
      <ul className="mt-3 space-y-1">
        {agent.signals.slice(0, 4).map((s) => (
          <li key={s.text} className="flex gap-2 text-sm text-paper">
            <span
              className={`mt-1.5 size-1.5 shrink-0 rounded-full ${s.tone === "up" ? "bg-up" : s.tone === "down" ? "bg-down" : "bg-hold"}`}
            />
            {s.text}
          </li>
        ))}
      </ul>
    </li>
  );
}
