import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { ResponsivePie } from "@nivo/pie";
import { animated } from "@react-spring/web";
import { getJson, redirectIfUnauthorized, apiFetch } from "../api";
import { OAUTH, TRADES } from "../endpoints";
import { CornerLink } from "../CornerLink";
import {
    errorTextClass,
    fieldClass,
    gainTextClass,
    panelClass,
    primaryButtonClass,
    scrollAreaClass,
    sectionTitleClass,
    tableClass,
} from "../styles";

interface Account {
    email: string;
}

export const Route = createFileRoute("/me")({
    loader: async (): Promise<Account | null> => {
        const result = await getJson<Account>(`${OAUTH}/me`);
        if (result.status === "unauthorized") throw redirect({ to: "/login" });
        return result.status === "ok" ? result.data : null;
    },
    component: PortfolioPage,
});

interface Trade {
    id: string;
    symbol: string;
    trade: "buy" | "sell";
    quantity: string;
    price: string;
    commission: string;
    currency: string;
    trade_date: string;
    created_at: string;
}

interface Holding {
    symbol: string;
    currency: string;
    shares: string;
    cost_cad: string;
    market_value_cad: string | null;
    note: string | null;
    gain_cad: string | null;
    gain_pct: string | null;
    weight_pct: string | null;
}

interface Split {
    id: string;
    symbol: string;
    numerator: number;
    denominator: number;
    ex_date: string;
    created_at: string;
}

type Row = ({ kind: "trade" } & Trade) | ({ kind: "split" } & Split);

const COLORS = [
    "#cba6f7",
    "#89b4fa",
    "#a6e3a1",
    "#fab387",
    "#f5c2e7",
    "#94e2d5",
    "#f9e2af",
    "#74c7ec",
];

const formatNum = (value: number, decimals = 2): string =>
    new Intl.NumberFormat("en-CA", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    }).format(value);

function today(): string {
    return new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto", })
}

async function errorDetail(res: Response, fallback: string): Promise<string> {
    const body = await res.json();
    return typeof body.detail === "string" ? body.detail : fallback;
}

function AccountCard({
    email,
    onLogout,
    busy,
}: {
    email: string;
    onLogout: () => void;
    busy: boolean;
}) {
    return (
        <div className={`${panelClass} order-first lg:order-none shrink-0 w-full px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <h1 className={`${sectionTitleClass} shrink-0`}>portfolio</h1>
                <p className="min-w-0 truncate text-sm font-medium text-ctp-subtext1 bg-ctp-base px-3 py-1 rounded-full border border-ctp-surface1">
                    {email}
                </p>
            </div>
            <button
                onClick={onLogout}
                disabled={busy}
                className={`${primaryButtonClass} shrink-0 px-4 py-1.5`}
            >
                log out
            </button>
        </div>
    );
}

function PortfolioPage() {
    const navigate = useNavigate();
    const account = Route.useLoaderData();

    const [loggingOut, setLoggingOut] = useState(false);

    const [trades, setTrades] = useState<Trade[] | null>(null);
    const [tradesLoadError, setTradesLoadError] = useState<string | null>(null);
    const [tradeError, setTradeError] = useState<string | null>(null);

    const [symbol, setSymbol] = useState("");
    const [trade, setTrade] = useState<"buy" | "sell">("buy");
    const [quantity, setQuantity] = useState("");
    const [price, setPrice] = useState("");
    const [tradeDate, setTradeDate] = useState(today());
    const [commission, setCommission] = useState("0");
    const [submitting, setSubmitting] = useState(false);
    const [holdings, setHoldings] = useState<Holding[] | null>(null);
    const [holdingsError, setHoldingsError] = useState<string | null>(null);
    const [holdingsLoading, setHoldingsLoading] = useState(true);

    const [splits, setSplits] = useState<Split[] | null>(null);
    const [mode, setMode] = useState<"trade" | "split">("trade");
    const [numerator, setNumerator] = useState("");
    const [denominator, setDenominator] = useState("");
    const [exDate, setExDate] = useState(today());
    
    const loadHoldings = useCallback(async () => {
        setHoldingsLoading(true);
        setHoldingsError(null);
        try {
            const res = await apiFetch(`${TRADES}/holdings`);
            if (redirectIfUnauthorized(navigate, res)) return;
            if (!res.ok) throw new Error(String(res.status));
            setHoldings(await res.json());
        } catch {
            setHoldingsError("holdings not loaded");
        } finally {
            setHoldingsLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        async function loadTrades() {
            setTradesLoadError(null);
            try {
                const [tradesRes, splitsRes] = await Promise.all([
                    apiFetch(TRADES),
                    apiFetch(`${TRADES}/splits`),
                ]);
                if (redirectIfUnauthorized(navigate, tradesRes, splitsRes)) return;
                if (!tradesRes.ok) throw new Error(String(tradesRes.status));
                if (!splitsRes.ok) throw new Error(String(splitsRes.status));
                setTrades(await tradesRes.json());
                setSplits(await splitsRes.json());
            } catch {
                setTradesLoadError("trades not loaded");
            }
        }
        loadTrades();
    }, [navigate]);

    useEffect(() => {
        loadHoldings();
    }, [loadHoldings]);

    async function handleAddTrade(e: React.SubmitEvent<HTMLFormElement>) {
        e.preventDefault();
        setTradeError(null);
        setSubmitting(true);
        try {
            const res = await apiFetch(TRADES, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    symbol,
                    trade,
                    quantity,
                    price,
                    commission,
                    trade_date: tradeDate,
                }),
            });
            if (redirectIfUnauthorized(navigate, res)) return;
            if (!res.ok) {
                setTradeError(await errorDetail(res, "trade error"));
                return;
            }
            const created: Trade = await res.json();
            setTrades((previous) =>
                [created, ...(previous ?? [])].sort(
                    (a, b) =>
                        b.trade_date.localeCompare(a.trade_date) ||
                        b.created_at.localeCompare(a.created_at),
                ),
            );
            loadHoldings();
            setQuantity("");
            setPrice("");
            setCommission("0");
            setTradeDate(today());
        } catch {
            setTradeError("server error");
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDeleteTrade(tradeId: string) {
        setTradeError(null);
        try {
            const res = await apiFetch(`${TRADES}/${tradeId}`, {
                method: "DELETE",
            });
            if (redirectIfUnauthorized(navigate, res)) return;
            if (!res.ok) {
                setTradeError(
                    await errorDetail(res, "could not delete the trade"),
                );
                return;
            }
            setTrades((previous) =>
                (previous ?? []).filter((trade) => trade.id !== tradeId),
            );
            loadHoldings();
        } catch {
            setTradeError("server error");
        }
    }

    async function handleAddSplit(e: React.SubmitEvent<HTMLFormElement>) {
        e.preventDefault();
        setTradeError(null);
        setSubmitting(true);
        try {
            const res = await apiFetch(`${TRADES}/splits`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    symbol,
                    numerator: Number(numerator),
                    denominator: Number(denominator),
                    ex_date: exDate,
                }),
            });
            if (redirectIfUnauthorized(navigate, res)) return;
            if (!res.ok) {
                setTradeError(await errorDetail(res, "split error"));
                return;
            }
            const created: Split = await res.json();
            setSplits((previous) => [created, ...(previous ?? [])]);
            loadHoldings();
            setNumerator("");
            setDenominator("");
            setExDate(today());
        } catch {
            setTradeError("server error");
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDeleteSplit(splitId: string) {
        setTradeError(null);
        try {
            const res = await apiFetch(`${TRADES}/splits/${splitId}`, {
                method: "DELETE",
            });
            if (redirectIfUnauthorized(navigate, res)) return;
            if (!res.ok) {
                setTradeError(
                    await errorDetail(res, "could not delete the split"),
                );
                return;
            }
            setSplits((previous) =>
                (previous ?? []).filter((split) => split.id !== splitId),
            );
            loadHoldings();
        } catch {
            setTradeError("server error");
        }
    }

    async function logout() {
        setLoggingOut(true);
        await fetch(`${OAUTH}/logout`, { method: "POST" });
        setLoggingOut(false);
        navigate({ to: "/" });
    }

    if (!account) return <p>account not found</p>;

    const cadFormat = new Intl.NumberFormat("en-CA", {
        style: "currency",
        currency: "CAD",
        maximumFractionDigits: 2,
    });
    const loadedHoldings = holdings ?? [];
    const pieData = loadedHoldings
        .filter((h) => h.market_value_cad !== null)
        .map((h) => ({
            id: h.symbol,
            value: Number(h.weight_pct),
            amount: Number(h.market_value_cad),
        }));
    const totalValueCad = loadedHoldings.reduce(
        (sum, h) =>
            sum + (h.market_value_cad !== null ? Number(h.market_value_cad) : 0),
        0,
    );
    const formattedTotal = cadFormat.format(totalValueCad);

    const unpriced = loadedHoldings
        .filter((holding) => holding.market_value_cad === null)
        .map((holding) => holding.symbol);
    const priceUnavailable = loadedHoldings.some(
        (holding) => holding.note === "could not connect to yfinance",
    );

    const dateOf = (row: Row) =>
        row.kind === "trade" ? row.trade_date : row.ex_date;
    const tableRows: Row[] = [
        ...(trades ?? []).map((t): Row => ({ kind: "trade", ...t })),
        ...(splits ?? []).map((s): Row => ({ kind: "split", ...s })),
    ].sort(
        (a, b) =>
            dateOf(b).localeCompare(dateOf(a)) ||
            b.created_at.localeCompare(a.created_at),
    );

    return (
        <div className="flex min-h-screen flex-col items-center px-4 pt-16 pb-8 lg:pt-30 text-ctp-text">
            <CornerLink to="/acb" side="right">
                acb →
            </CornerLink>
            <CornerLink to="/" side="left">
                ← home
            </CornerLink>
            <div className="flex w-full max-w-7xl flex-col items-start gap-5 lg:flex-row">
                <div className="flex w-full min-h-0 flex-col gap-5 lg:w-[40vh] lg:min-w-[360px] lg:shrink-0 lg:max-h-[80vh]">
                    <div className={`${panelClass} relative flex h-[300px] w-full shrink-0 flex-col p-6 sm:h-[340px] lg:h-[40vh] lg:min-h-[340px]`}>
                        <h2 className={`mb-2 shrink-0 ${sectionTitleClass}`}>
                            holdings
                        </h2>
                        {holdingsLoading && holdings === null ? (
                            <p className="text-ctp-subtext1">loading…</p>
                        ) : holdingsError && holdings === null ? (
                            <p className={errorTextClass}>{holdingsError}</p>
                        ) : loadedHoldings.length === 0 ? (
                            <p className="text-ctp-subtext1">nothing held</p>
                        ) : pieData.length === 0 ? null : (
                            <div className="min-h-0 flex-1">
                                <ResponsivePie
                                    data={pieData}
                                    colors={COLORS}
                                    valueFormat={(value) => `${value}%`}
                                    margin={{
                                        top: 24,
                                        right: 72,
                                        bottom: 24,
                                        left: 72,
                                    }}
                                    innerRadius={0.58}
                                    padAngle={0.6}
                                    cornerRadius={2}
                                    activeOuterRadiusOffset={8}
                                    layers={[
                                        "arcs",
                                        "arcLabels",
                                        "arcLinkLabels",
                                        "legends",
                                        ({ centerX, centerY, innerRadius }) => {
                                            const valueSize = Math.max(
                                                10,
                                                Math.min(
                                                    18,
                                                    (innerRadius * 1.7) /
                                                        (Math.max(
                                                            formattedTotal.length,
                                                            6,
                                                        ) *
                                                            0.62),
                                                ),
                                            );
                                            const labelSize = Math.max(
                                                9,
                                                Math.round(valueSize * 0.72),
                                            );
                                            return (
                                                <text
                                                    key="center-total"
                                                    x={centerX}
                                                    y={centerY}
                                                    textAnchor="middle"
                                                    dominantBaseline="central"
                                                    style={{
                                                        pointerEvents: "none",
                                                    }}
                                                >
                                                    <tspan
                                                        x={centerX}
                                                        dy="-0.4em"
                                                        fill="#CDD6F4"
                                                        fontSize={`${valueSize}px`}
                                                        fontWeight={600}
                                                    >
                                                        {formattedTotal}
                                                    </tspan>
                                                    <tspan
                                                        x={centerX}
                                                        dy="1.4em"
                                                        fill="#a6adc8"
                                                        fontSize={`${labelSize}px`}
                                                        fontWeight={400}
                                                    >
                                                        CAD
                                                    </tspan>
                                                </text>
                                            );
                                        },
                                    ]}
                                    sortByValue={true}
                                    enableArcLabels={false}
                                    enableArcLinkLabels={true}
                                    arcLinkLabelsSkipAngle={10}
                                    arcLinkLabelsDiagonalLength={10}
                                    arcLinkLabelsStraightLength={10}
                                    arcLinkLabelsTextOffset={4}
                                    arcLinkLabelsTextColor="#CDD6F4"
                                    arcLinkLabelsThickness={2}
                                    arcLinkLabelsColor={{ from: "color" }}
                                    arcLinkLabel={(d) =>
                                        `${d.id}|${Number(d.value)}%`
                                    }
                                    arcLinkLabelComponent={(d) => {
                                        const parts = d.label.split("|");
                                        return (
                                            <animated.g
                                                opacity={d.style.opacity}
                                            >
                                                <animated.path
                                                    fill="none"
                                                    stroke={d.style.linkColor}
                                                    strokeWidth={
                                                        d.style.thickness
                                                    }
                                                    d={d.style.path}
                                                />
                                                <animated.text
                                                    transform={
                                                        d.style.textPosition
                                                    }
                                                    textAnchor={
                                                        d.style.textAnchor
                                                    }
                                                    dominantBaseline="central"
                                                    style={{
                                                        fontSize: "12px",
                                                        fill: "#CDD6F4",
                                                        fontWeight: 600,
                                                    }}
                                                >
                                                    <tspan x={0} dy="-6">
                                                        {parts[0]}
                                                    </tspan>
                                                    <tspan
                                                        x={0}
                                                        dy="15"
                                                        fill="#999999"
                                                        fontSize="11px"
                                                        fontWeight={400}
                                                    >
                                                        {parts[1]}
                                                    </tspan>
                                                </animated.text>
                                            </animated.g>
                                        );
                                    }}
                                    tooltip={({ datum }) => (
                                        <div className="flex items-center gap-2 whitespace-nowrap rounded-md border border-ctp-surface0 bg-ctp-crust px-2.5 py-1.5 text-xs text-ctp-text shadow-lg">
                                            <span
                                                className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                                                style={{
                                                    backgroundColor:
                                                        datum.color,
                                                }}
                                            />
                                            <span className="font-semibold">
                                                {datum.id}
                                            </span>
                                            <span className="text-ctp-subtext1">
                                                {cadFormat.format(
                                                    datum.data.amount,
                                                )}{" "}
                                                ({datum.value}%)
                                            </span>
                                        </div>
                                    )}
                                />
                            </div>
                        )}
                        {unpriced.length > 0 &&
                        priceUnavailable &&
                        pieData.length === 0 ? (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                <p className="text-xs text-ctp-red-500">
                                    could not connect to yfinance
                                </p>
                            </div>
                        ) : (
                            unpriced.length > 0 && (
                                <p
                                    className={`mt-3 text-xs ${priceUnavailable ? "text-center text-ctp-red-500" : "text-ctp-subtext1"}`}
                                >
                                    {priceUnavailable
                                        ? "could not connect to yfinance"
                                        : `no price for ${unpriced.join(", ")}`}
                                </p>
                            )
                        )}
                    </div>
                    <div className={`${panelClass} flex min-h-0 flex-col px-4 sm:px-6 pt-2 pb-6`}>
                        <h2 className={`${sectionTitleClass} pt-4`}>
                            performance
                        </h2>
                        {holdingsError && holdings !== null && (
                            <p className={`mb-2 text-xs ${errorTextClass}`}>
                                {holdingsError}; showing previous data
                            </p>
                        )}
                        <div className={`min-h-0 overflow-x-auto ${scrollAreaClass}`}>
                            <table className={`${tableClass} whitespace-nowrap tabular-nums [&_th]:px-2 [&_td]:px-2 [&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0`}>
                                <thead className="sticky top-0 bg-ctp-mantle">
                                    <tr className="border-b border-ctp-surface1">
                                        <th className="py-2">symbol</th>
                                        <th className="text-right">shares</th>
                                        <th className="text-right">value</th>
                                        <th className="text-right">
                                            performance
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loadedHoldings.map((h) => (
                                        <tr
                                            key={h.symbol}
                                            className="border-b border-ctp-surface0 last:border-b-0 "
                                        >
                                            <td className="py-2">{h.symbol}</td>
                                            <td className="text-right">
                                                {formatNum(Number(h.shares), 4)}
                                            </td>
                                            <td className="text-right">
                                                {h.market_value_cad == null
                                                    ? "—"
                                                    : formatNum(
                                                          Number(
                                                              h.market_value_cad,
                                                          ),
                                                      )}
                                            </td>
                                            <td
                                                className={`text-right ${h.gain_cad == null ? "" : gainTextClass(Number(h.gain_cad))}`}
                                            >
                                                {h.gain_cad == null
                                                    ? ""
                                                    : `${Number(h.gain_cad) > 0 ? "+" : ""}${formatNum(Number(h.gain_cad))} (${
                                                          Number(h.gain_pct) > 0
                                                              ? "+"
                                                              : ""
                                                      }${formatNum(Number(h.gain_pct))}%)`}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:min-h-0 lg:flex-col lg:gap-5 lg:max-h-[80vh]">
                    <AccountCard
                        email={account.email}
                        onLogout={logout}
                        busy={loggingOut}
                    />
                    <section className={`${panelClass} w-full shrink-0 p-4 sm:p-6 space-y-3`}>
                            <div className="flex items-center justify-between">
                                <h2 className={sectionTitleClass}>
                                    {mode === "trade" ? "add a trade" : "add a split"}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMode(mode === "trade" ? "split" : "trade");
                                        setTradeError(null);
                                    }}
                                    className="rounded-lg border border-ctp-surface1 bg-ctp-base px-3 py-1 text-xs font-semibold text-ctp-flamingo hover:border-ctp-flamingo-900 hover:text-ctp-flamingo-700"
                                >
                                    {mode === "trade" ? "split" : "trade"}
                                </button>
                            </div>
                            {mode === "trade" ? (
                            <form
                                onSubmit={handleAddTrade}
                                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                            >
                                <input
                                    placeholder="symbol"
                                    value={symbol}
                                    onChange={(e) => setSymbol(e.target.value)}
                                    required
                                    className={fieldClass}
                                />
                                <select
                                    value={trade}
                                    onChange={(e) =>
                                        setTrade(
                                            e.target.value as "buy" | "sell",
                                        )
                                    }
                                    className={fieldClass}
                                >
                                    <option value="buy">buy</option>
                                    <option value="sell">sell</option>
                                </select>
                                <input
                                    placeholder="quantity"
                                    inputMode="decimal"
                                    value={quantity}
                                    onChange={(e) =>
                                        setQuantity(e.target.value)
                                    }
                                    required
                                    className={fieldClass}
                                />
                                <input
                                    placeholder="price"
                                    inputMode="decimal"
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)}
                                    required
                                    className={fieldClass}
                                />
                                <input
                                    placeholder="commission"
                                    inputMode="decimal"
                                    value={commission}
                                    onChange={(e) =>
                                        setCommission(e.target.value)
                                    }
                                    required
                                    className={fieldClass}
                                />
                                <input
                                    type="date"
                                    value={tradeDate}
                                    lang="en-GB"
                                    onChange={(e) =>
                                        setTradeDate(e.target.value)
                                    }
                                    onClick={(e) =>
                                        e.currentTarget.showPicker?.()
                                    }
                                    max={today()}
                                    required
                                    className={fieldClass}
                                />
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className={`${primaryButtonClass} sm:col-span-2 py-2`}
                                >
                                    {submitting ? "adding…" : "add trade"}
                                </button>
                            </form>
                            ) : (
                            <form
                                onSubmit={handleAddSplit}
                                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                            >
                                <input
                                    placeholder="symbol"
                                    value={symbol}
                                    onChange={(e) => setSymbol(e.target.value)}
                                    required
                                    className={fieldClass}
                                />
                                <div className="flex items-center gap-2">
                                    <input
                                        placeholder="new"
                                        inputMode="numeric"
                                        value={numerator}
                                        onChange={(e) =>
                                            setNumerator(e.target.value)
                                        }
                                        required
                                        className={`${fieldClass} min-w-0 flex-1`}
                                    />
                                    <span className="text-ctp-subtext1">:</span>
                                    <input
                                        placeholder="old"
                                        inputMode="numeric"
                                        value={denominator}
                                        onChange={(e) =>
                                            setDenominator(e.target.value)
                                        }
                                        required
                                        className={`${fieldClass} min-w-0 flex-1`}
                                    />
                                </div>
                                <input
                                    type="date"
                                    value={exDate}
                                    lang="en-GB"
                                    onChange={(e) => setExDate(e.target.value)}
                                    onClick={(e) =>
                                        e.currentTarget.showPicker?.()
                                    }
                                    max={today()}
                                    required
                                    className={fieldClass}
                                />
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className={`${primaryButtonClass} sm:col-span-2 py-2`}
                                >
                                    {submitting ? "adding…" : "add split"}
                                </button>
                            </form>
                            )}
                            {tradeError && (
                                <p className={errorTextClass}>{tradeError}</p>
                            )}
                    </section>
                    <section className={`${panelClass} flex w-full min-h-0 flex-col p-4 sm:p-6`}>
                        <h2 className={sectionTitleClass}>
                            trades
                        </h2>
                            {tradesLoadError && trades === null ? (
                                <p className={errorTextClass}>
                                    {tradesLoadError}
                                </p>
                            ) : trades === null ? (
                                <p className="text-ctp-subtext1">loading…</p>
                            ) : tableRows.length === 0 ? (
                                <p className="text-ctp-subtext1">
                                    no trades yet
                                </p>
                            ) : null}
                            <div className={`min-h-0 overflow-x-auto ${scrollAreaClass}`}>
                                <table className={`${tableClass} whitespace-nowrap tabular-nums [&_th]:px-2 [&_td]:px-2 [&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0`}>
                                    <thead className="sticky top-0 bg-ctp-mantle">
                                        <tr className="border-b border-ctp-surface1">
                                            <th className="py-2">date</th>
                                            <th>symbol</th>
                                            <th>trade</th>
                                            <th className="text-right">
                                                quantity
                                            </th>
                                            <th className="text-right">
                                                price
                                            </th>
                                            <th className="text-right">
                                                commission
                                            </th>
                                            <th className="text-right">
                                                currency
                                            </th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {tableRows.map((row) => {
                                            if (row.kind === "split") {
                                                return (
                                                    <tr
                                                        key={`split-${row.id}`}
                                                        className="border-b border-ctp-surface0 last:border-b-0"
                                                    >
                                                        <td className="py-2">
                                                            {row.ex_date}
                                                        </td>
                                                        <td>{row.symbol}</td>
                                                        <td className="text-ctp-mauve-300">
                                                            split
                                                        </td>
                                                        <td className="text-right">
                                                            {`${row.numerator}:${row.denominator}`}
                                                        </td>
                                                        <td className="text-right">—</td>
                                                        <td className="text-right">—</td>
                                                        <td className="text-right">—</td>
                                                        <td className="text-right">
                                                            <button
                                                                onClick={() =>
                                                                    handleDeleteSplit(row.id)
                                                                }
                                                                className="pl-2 text-sm text-ctp-red-500 hover:text-ctp-red-700"
                                                            >
                                                                ×
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            }
                                            const t = row;
                                            return (
                                            <tr
                                                key={`trade-${t.id}`}
                                                className="border-b border-ctp-surface0 last:border-b-0 \"
                                            >
                                                <td className="py-2">
                                                    {t.trade_date}
                                                </td>
                                                <td>{t.symbol}</td>
                                                <td
                                                    className={
                                                        t.trade === "buy"
                                                            ? "text-ctp-green-300"
                                                            : "text-ctp-red-300"
                                                    }
                                                >
                                                    {t.trade}
                                                </td>
                                                <td className="text-right">
                                                    {formatNum(
                                                        Number(t.quantity),
                                                        4,
                                                    )}
                                                </td>
                                                <td className="text-right">
                                                    {formatNum(Number(t.price))}
                                                </td>
                                                <td className="text-right">
                                                    {formatNum(
                                                        Number(t.commission),
                                                    )}
                                                </td>
                                                <td className="text-right">
                                                    {t.currency}
                                                </td>
                                                <td className="text-right">
                                                    <button
                                                        onClick={() =>
                                                            handleDeleteTrade(
                                                                t.id,
                                                            )
                                                        }
                                                        className="pl-2 text-sm text-ctp-red-500 hover:text-ctp-red-700"
                                                    >
                                                        ×
                                                    </button>
                                                </td>
                                            </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
