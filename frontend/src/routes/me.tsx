import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { ResponsivePie } from "@nivo/pie";
import { animated } from "@react-spring/web";
import { OAUTH, TRADES } from "../endpoints";
import { CornerLink } from "../CornerLink";
import {
    errorTextClass,
    fieldClass,
    gainTextClass,
    pageTitleClass,
    panelClass,
    primaryButtonClass,
    scrollAreaClass,
    sectionTitleClass,
    tableClass,
} from "../styles";

export const Route = createFileRoute("/me")({
    component: PortfolioPage,
});

interface Account {
    email: string;
}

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

function today(): string {
    return new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto", })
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
        <div className={`${panelClass} shrink-0 w-full p-6 flex flex-col items-center text-center space-y-4`}>
            <h1 className={pageTitleClass}>portfolio</h1>
            <p className="text-sm font-medium text-ctp-subtext1 bg-ctp-base px-3 py-1.5 rounded-full border border-ctp-surface1">
                {email}
            </p>
            <button
                onClick={onLogout}
                disabled={busy}
                className={`${primaryButtonClass} w-full py-2`}
            >
                log out
            </button>
        </div>
    );
}

function PortfolioPage() {
    const navigate = useNavigate();

    const [account, setAccount] = useState<Account | null>(null);
    const [accountError, setAccountError] = useState<string | null>(null);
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
    
    useEffect(() => {
        async function loadAccount() {
            try {
                const response = await fetch(`${OAUTH}/me`);
                if (response.status == 401) {
                    navigate({ to: "/login" });
                    return;
                }
                if (!response.ok) throw new Error(String(response.status));
                setAccount(await response.json());
            } catch {
                setAccountError("account not found");
            }
        }
        loadAccount();
    }, [navigate]);
    
    const loadHoldings = useCallback(async () => {
        setHoldingsLoading(true);
        setHoldingsError(null);
        try {
            const res = await fetch(`${TRADES}/holdings`);
            if (res.status === 401) {
                navigate({ to: "/login" });
                return;
            }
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
                    fetch(TRADES),
                    fetch(`${TRADES}/splits`),
                ]);
                if (tradesRes.status === 401 || splitsRes.status === 401) {
                    navigate({ to: "/login" });
                    return;
                }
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
            const res = await fetch(TRADES, {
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
            if (res.status === 401) {
                navigate({ to: "/login" });
                return;
            }
            if (!res.ok) {
                const body = await res.json();
                setTradeError(
                    typeof body.detail === "string"
                        ? body.detail
                        : "trade error",
                );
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
            const res = await fetch(`${TRADES}/${tradeId}`, {
                method: "DELETE",
            });
            if (res.status === 401) {
                navigate({ to: "/login" });
                return;
            }
            if (!res.ok) {
                const body = await res.json();
                setTradeError(
                    typeof body.detail === "string"
                        ? body.detail
                        : "could not delete the trade",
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
            const res = await fetch(`${TRADES}/splits`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    symbol,
                    numerator: Number(numerator),
                    denominator: Number(denominator),
                    ex_date: exDate,
                }),
            });
            if (res.status === 401) {
                navigate({ to: "/login" });
                return;
            }
            if (!res.ok) {
                const body = await res.json();
                setTradeError(
                    typeof body.detail === "string" ? body.detail : "split error",
                );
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
            const res = await fetch(`${TRADES}/splits/${splitId}`, {
                method: "DELETE",
            });
            if (res.status === 401) {
                navigate({ to: "/login" });
                return;
            }
            if (!res.ok) {
                const body = await res.json();
                setTradeError(
                    typeof body.detail === "string"
                        ? body.detail
                        : "could not delete the split",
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

    if (accountError) return <p>{accountError}</p>;
    if (!account) return <p>loading..</p>;

    const loadedHoldings = holdings ?? [];
    const pieData = loadedHoldings
        .filter(
            (h): h is typeof h & { market_value_cad: number } =>
                h.market_value_cad !== null,
        )
        .map((h) => ({
            id: h.symbol,
            value: Number(h.weight_pct),
        }));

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
        <div className="flex min-h-screen flex-col items-center px-4 pt-30 text-ctp-text">
            <CornerLink to="/acb" side="right">
                acb →
            </CornerLink>
            <CornerLink to="/" side="left">
                ← home
            </CornerLink>
            <div className="flex w-full max-w-7xl items-start gap-8">
                <div className="flex max-h-[80vh] min-h-0 flex-col gap-8">
                    <div className={`${panelClass} w-[40vh] h-[40vh] shrink-0 relative p-6`}>
                        <h2 className={`mb-4 ${sectionTitleClass}`}>
                            holdings
                        </h2>
                        {holdingsLoading && holdings === null ? (
                            <p className="text-ctp-subtext1">loading…</p>
                        ) : holdingsError && holdings === null ? (
                            <p className={errorTextClass}>{holdingsError}</p>
                        ) : loadedHoldings.length === 0 ? (
                            <p className="text-ctp-subtext1">nothing held</p>
                        ) : pieData.length === 0 ? null : (
                            <ResponsivePie
                                data={pieData}
                                colors={COLORS}
                                valueFormat={(value) => `${value}%`}
                                margin={{
                                    top: 40,
                                    right: 100,
                                    bottom: 100,
                                    left: 100,
                                }}
                                innerRadius={0.5}
                                padAngle={0.6}
                                cornerRadius={2}
                                activeOuterRadiusOffset={8}

                                sortByValue={true}
                                enableArcLabels={false}

                                enableArcLinkLabels={true}
                                arcLinkLabelsSkipAngle={10}
                                arcLinkLabelsTextColor="#CDD6F4"
                                arcLinkLabelsThickness={2}
                                arcLinkLabelsColor={{ from: "color" }}

                                arcLinkLabel={(d) =>
                                    `${d.id}|${Number(d.value)}%`
                                }
                                arcLinkLabelComponent={(d) => {
                                    const parts = d.label.split("|");
                                    return (
                                        <animated.g opacity={d.style.opacity}>
                                            <animated.path
                                                fill="none"
                                                stroke={d.style.linkColor}
                                                strokeWidth={d.style.thickness}
                                                d={d.style.path}
                                            />
                                            <animated.text
                                                transform={d.style.textPosition}
                                                textAnchor={d.style.textAnchor}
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
                                                    dy="16"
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
                                arcLabelsSkipAngle={10}
                                arcLabelsTextColor={{
                                    from: "color",
                                    modifiers: [["darker", 2]],
                                }}

                                theme={{
                                    tooltip: {
                                        container: {
                                            background: "#11111B",
                                            color: "#CDD6F4",
                                            fontSize: "12px",
                                        },
                                    },
                                }}
                            />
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
                    <div className={`${panelClass} flex min-h-0 flex-col px-8 pt-2 pb-6`}>
                        <h2 className={`${sectionTitleClass} pt-4`}>
                            performance
                        </h2>
                        {holdingsError && holdings !== null && (
                            <p className={`mb-2 text-xs ${errorTextClass}`}>
                                {holdingsError}; showing previous data
                            </p>
                        )}
                        <div className={`min-h-0 ${scrollAreaClass}`}>
                            <table className={tableClass}>
                                <thead className="sticky top-0 bg-ctp-mantle">
                                    <tr className="border-b border-ctp-surface1">
                                        <th className="py-2">symbol</th>
                                        <th>shares</th>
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
                                            <td>
                                                {Number(h.shares).toFixed(4)}
                                            </td>
                                            <td className="text-right">
                                                {h.market_value_cad == null
                                                    ? "—"
                                                    : Number(
                                                          h.market_value_cad,
                                                      ).toFixed(2)}
                                            </td>
                                            <td
                                                className={`text-right ${h.gain_cad == null ? "" : gainTextClass(Number(h.gain_cad))}`}
                                            >
                                                {h.gain_cad == null
                                                    ? ""
                                                    : `${Number(h.gain_cad) > 0 ? "+" : ""}${h.gain_cad} (${
                                                          Number(h.gain_pct) > 0
                                                              ? "+"
                                                              : ""
                                                      }${h.gain_pct}%)`}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div className="flex max-h-[80vh] min-h-0 w-full flex-col gap-8">
                    <AccountCard
                        email={account.email}
                        onLogout={logout}
                        busy={loggingOut}
                    />
                    <div className={`${panelClass} flex min-h-0 flex-col p-6`}>
                        <section className="space-y-3">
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
                                className="grid grid-cols-2 gap-3"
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
                                    className={`${primaryButtonClass} col-span-2 py-2`}
                                >
                                    {submitting ? "adding…" : "add trade"}
                                </button>
                            </form>
                            ) : (
                            <form
                                onSubmit={handleAddSplit}
                                className="grid grid-cols-2 gap-3"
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
                                    className={`${primaryButtonClass} col-span-2 py-2`}
                                >
                                    {submitting ? "adding…" : "add split"}
                                </button>
                            </form>
                            )}
                            {tradeError && (
                                <p className={errorTextClass}>{tradeError}</p>
                            )}
                        </section>
                        <section className="flex min-h-0 flex-col">
                            <h2 className={`${sectionTitleClass} pt-4`}>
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
                            <div className={`min-h-0 ${scrollAreaClass}`}>
                                <table className={tableClass}>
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
                                                    {Number(t.quantity).toFixed(
                                                        4,
                                                    )}
                                                </td>
                                                <td className="text-right">
                                                    {Number(t.price).toFixed(2)}
                                                </td>
                                                <td className="text-right">
                                                    {Number(
                                                        t.commission,
                                                    ).toFixed(2)}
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
        </div>
    );
}
