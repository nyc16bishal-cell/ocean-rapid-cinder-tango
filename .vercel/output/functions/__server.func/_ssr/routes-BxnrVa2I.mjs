import { i as __toESM } from "../_runtime.mjs";
import { U as isRedirect, b as require_jsx_runtime, q as require_react, y as useRouter } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as TSS_SERVER_FUNCTION, r as getServerFnById, t as createServerFn } from "./ssr.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
import { i as ResponsiveContainer, n as YAxis, r as Area, t as AreaChart } from "../_libs/recharts+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-BxnrVa2I.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function useServerFn(serverFn) {
	const router = useRouter();
	return import_react.useCallback(async (...args) => {
		try {
			const res = await serverFn(...args);
			if (isRedirect(res)) throw res;
			return res;
		} catch (err) {
			if (isRedirect(err)) {
				err.options._fromLocation = router.stores.location.get();
				return router.navigate(router.resolveRedirect(err).options);
			}
			throw err;
		}
	}, [router, serverFn]);
}
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var analyzeTicker = createServerFn({ method: "POST" }).validator((input) => object({ ticker: string().trim().min(1).max(12).regex(/^[A-Za-z0-9.^:-]+$/, "Use a ticker like AAPL or BRK-B") }).parse(input)).handler(createSsrRpc("8615512880276826adf453791eaa362b3d4539016fc7ce980a48a0693c134958"));
var STAGES = [
	"Pulling the tape",
	"Reading fundamentals",
	"Weighing options and the sector",
	"Folding the eight scores"
];
function toneClass(n) {
	if (n > .08) return "text-up";
	if (n < -.08) return "text-down";
	return "text-hold";
}
function fmt(n, digits = 2) {
	return (n > 0 ? "+" : "") + n.toFixed(digits);
}
function Home() {
	const run = useServerFn(analyzeTicker);
	const [ticker, setTicker] = (0, import_react.useState)("AAPL");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [stage, setStage] = (0, import_react.useState)(0);
	const [error, setError] = (0, import_react.useState)(null);
	const [report, setReport] = (0, import_react.useState)(null);
	async function onSubmit(e) {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto min-h-screen max-w-6xl px-4 pb-16 pt-8 sm:px-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-mono text-xs tracking-widest text-lime uppercase",
						children: "Nine desk"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "mt-2 font-serif text-4xl leading-none text-paper sm:text-5xl",
						children: "Eight scores. One verdict."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 max-w-xl text-sm leading-relaxed text-mist",
						children: "Type a ticker. The same scoring rules from the Colab analyzer run here against live prices, options, headlines, and the street — no notebook to keep open."
					})
				] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit,
					className: "flex w-full gap-2 sm:w-auto",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "sr-only",
							htmlFor: "ticker",
							children: "Ticker"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							id: "ticker",
							value: ticker,
							onChange: (e) => setTicker(e.target.value.toUpperCase()),
							autoCapitalize: "characters",
							spellCheck: false,
							maxLength: 12,
							placeholder: "AAPL",
							className: "h-12 min-w-0 flex-1 rounded-full border border-line bg-panel px-5 font-mono text-base tracking-wide text-paper outline-none placeholder:text-mist focus:border-lime sm:w-40 sm:flex-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: busy,
							className: "h-12 shrink-0 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-60",
							children: busy ? "Scoring" : "Score"
						})
					]
				})]
			}),
			busy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
				className: "mt-8 grid gap-2 sm:grid-cols-4",
				"aria-live": "polite",
				children: STAGES.map((label, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: `rounded-2xl border px-4 py-3 text-sm ${i <= stage ? "border-lime bg-panel text-paper" : "border-line bg-ink text-mist"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "font-mono text-xs text-lime",
						children: ["0", i + 1]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1",
						children: label
					})]
				}, label))
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-8 rounded-card border border-down/40 bg-panel px-4 py-3 text-sm text-down",
				role: "alert",
				children: error
			}),
			!report && !busy && !error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-16 max-w-md font-serif text-2xl leading-snug text-mist",
				children: "Try AAPL, MSFT, NVDA, or any US symbol. Scores refresh from the tape, not from a saved notebook run."
			}),
			report && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Report, { report })
		]
	});
}
function Report({ report }) {
	const spark = (0, import_react.useMemo)(() => report.spark.map((v, i) => ({
		i,
		v
	})), [report.spark]);
	const up = report.changePct >= 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "mt-8 space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid gap-4 lg:grid-cols-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "rounded-card border border-line bg-panel p-5 sm:p-7 lg:col-span-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-start justify-between gap-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "font-mono text-xs tracking-widest text-mist",
									children: report.ticker
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "mt-1 font-serif text-3xl text-paper sm:text-4xl",
									children: report.name
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-sm text-mist",
									children: report.sector
								})
							] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-right",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "font-mono text-3xl text-paper",
									children: ["$", report.price.toFixed(2)]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: `font-mono text-sm ${up ? "text-up" : "text-down"}`,
									children: [fmt(report.changePct), "% today"]
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-4 h-28",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResponsiveContainer, {
								width: "100%",
								height: "100%",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(AreaChart, {
									data: spark,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(YAxis, {
										domain: ["dataMin", "dataMax"],
										hide: true
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Area, {
										type: "monotone",
										dataKey: "v",
										stroke: "var(--color-lime)",
										fill: "var(--color-lime)",
										fillOpacity: .12,
										strokeWidth: 1.5
									})]
								})
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
							className: "mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
									k: "20-day low",
									v: `$${report.support.toFixed(2)}`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
									k: "20-day high",
									v: `$${report.resistance.toFixed(2)}`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
									k: "52-week",
									v: report.low52 && report.high52 ? `$${report.low52.toFixed(0)}–$${report.high52.toFixed(0)}` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
									k: "P/E",
									v: report.pe ? report.pe.toFixed(1) : "—"
								})
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "flex flex-col justify-between rounded-card border border-line bg-panel-2 p-5 sm:p-7",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-mono text-xs tracking-widest text-mist",
								children: "Combined"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: `mt-2 font-serif text-5xl ${toneClass(report.combined)}`,
								children: report.verdict
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 font-mono text-lg text-paper",
								children: fmt(report.combined, 4)
							})
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-6 text-sm leading-relaxed text-paper",
							children: report.briefing
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-4 font-mono text-xs text-mist",
							children: "Weights: tech 20 · news 15 · insider 15 · fund 15 · options 15 · macro 10 · social 5 · analysts 5"
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "grid gap-3 sm:grid-cols-2",
				children: report.agents.map((agent) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AgentCard, { agent }, agent.id))
			}),
			report.headlines.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
				className: "rounded-card border border-line bg-panel p-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: "font-mono text-xs tracking-widest text-mist uppercase",
					children: "Headlines in the score"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "mt-3 space-y-2",
					children: report.headlines.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
						className: "text-sm leading-snug text-paper",
						children: h
					}, h))
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs text-mist",
				children: "Educational read of public market data. Not a recommendation to buy or sell."
			})
		]
	});
}
function Stat({ k, v }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
		className: "text-mist",
		children: k
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
		className: "font-mono text-paper",
		children: v
	})] });
}
function AgentCard({ agent }) {
	const width = Math.min(100, Math.abs(agent.score) * 100);
	const positive = agent.score >= 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "rounded-card border border-line bg-panel p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-baseline justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: "text-base text-paper",
					children: agent.label
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-mist",
					children: agent.note
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: `font-mono text-lg ${toneClass(agent.score)}`,
					children: fmt(agent.score)
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative mt-3 h-1.5 overflow-hidden rounded-full bg-ink",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-0 left-1/2 h-full w-px bg-line" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `absolute top-0 h-full ${positive ? "bg-up" : "bg-down"}`,
					style: {
						width: `${width / 2}%`,
						left: positive ? "50%" : `${50 - width / 2}%`
					}
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-2 font-mono text-xs text-mist",
				children: [
					"weight ",
					Math.round(agent.weight * 100),
					"% · contribution ",
					fmt(agent.score * agent.weight, 3)
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "mt-3 space-y-1",
				children: agent.signals.slice(0, 4).map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "flex gap-2 text-sm text-paper",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `mt-1.5 size-1.5 shrink-0 rounded-full ${s.tone === "up" ? "bg-up" : s.tone === "down" ? "bg-down" : "bg-hold"}` }), s.text]
				}, s.text))
			})
		]
	});
}
//#endregion
export { Home as component };
