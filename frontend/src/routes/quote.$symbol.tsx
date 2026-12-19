import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import StockChart from "../StockChart";
import type { Candle, Volume, Price } from "../types";
import { BASE } from "../endpoints";
import { CornerLink } from "../CornerLink";

type ChartKind = "main" | "intraday";

type QuoteState =
    | { kind: "loading" }
    | { kind: "invalid" }
    | { kind: "error" }
    | { kind: "main"; candles: Candle[]; volumes: Volume[] }
    | { kind: "intraday"; candles: Candle[] };

export const Route = createFileRoute("/quote/$symbol")({
    component: QuotePage,
});

function QuotePage() {
    const { symbol: routeSymbol } = Route.useParams();
    const symbol = routeSymbol.toUpperCase();
    return <QuoteView key={symbol} symbol={symbol} />;
}

function QuoteView({ symbol }: { symbol: string }) {
    const [quote, setQuote] = useState<QuoteState>({ kind: "loading" });
    const [priceData, setPriceData] = useState<Price>();
    const [newCandle, setNewCandle] = useState<Candle>();
    const [activeChart, setActiveChart] = useState<ChartKind>("main");
    const [priceNotice, setPriceNotice] = useState<string | null>(null);
    const [candleNotice, setCandleNotice] = useState<string | null>(null);

    function switchChart(next: ChartKind) {
        setActiveChart(next);
        setQuote({ kind: "loading" });
        setCandleNotice(null);
        setNewCandle(undefined);
    }

    useEffect(() => {
        const controller = new AbortController();

        async function fetchData() {
            const endpoint =
                activeChart === "main"
                    ? `${BASE}/quote/${symbol}`
                    : `${BASE}/quoteid/${symbol}`;
            let response: Response;
            try {
                response = await fetch(endpoint, { signal: controller.signal });
            } catch {
                if (controller.signal.aborted) return;
                setQuote({ kind: "error" });
                return;
            }
            if (!response.ok) {
                if (controller.signal.aborted) return;
                setQuote(
                    response.status === 404
                        ? { kind: "invalid" }
                        : { kind: "error" },
                );
                return;
            }
            const quoteData = await response.json();
            if (controller.signal.aborted) return;
            if (activeChart === "main") {
                const [[candles, volumes], price] = quoteData;
                setQuote({ kind: "main", candles, volumes });
                setPriceData(price);
            } else {
                const [candles, price] = quoteData;
                setQuote({ kind: "intraday", candles });
                setPriceData(price);
            }
        }
        fetchData();

        return () => {
            controller.abort();
        };
    }, [symbol, activeChart]);

    useEffect(() => {
        const eventSource = new EventSource(`${BASE}/price/${symbol}`);
        eventSource.onopen = () => setPriceNotice(null);
        eventSource.onerror = () =>
            setPriceNotice("could not connect to yfinance");

        eventSource.onmessage = (event) => {
            const price: Price = JSON.parse(event.data);
            setPriceData(price);
        };
        eventSource.addEventListener("closed", (event) => {
            setPriceNotice((event as MessageEvent).data);
            eventSource.close();
        });

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    useEffect(() => {
        if (activeChart !== "intraday") return;

        const eventSource = new EventSource(`${BASE}/idcandles/${symbol}`);
        eventSource.onopen = () => setCandleNotice(null);
        eventSource.onerror = () =>
            setCandleNotice("could not connect to yfinance");

        eventSource.onmessage = (event) => {
            const candle: Candle = JSON.parse(event.data);
            setNewCandle(candle);
        };
        eventSource.addEventListener("closed", (event) => {
            setCandleNotice((event as MessageEvent).data);
            eventSource.close();
        });

        return () => {
            eventSource.close();
        };
    }, [symbol, activeChart]);

    const notice = priceNotice ?? candleNotice;

    return (
        <div className="text-ctp-text min-h-screen bg-ctp-base flex justify-center items-center ">
            <CornerLink to="/" side="left">
                ← home
            </CornerLink>
            {quote.kind === "invalid" ? (
                <span className="text-ctp-red-500">invalid symbol</span>
            ) : quote.kind === "error" ? (
                <span className="text-ctp-red-500">
                    could not connect to yfinance
                </span>
            ) : quote.kind === "loading" ? (
                "loading..."
            ) : quote.kind === "main" ? (
                <StockChart
                    mode="main"
                    priceData={priceData}
                    symbol={symbol}
                    candleData={quote.candles}
                    volumeData={quote.volumes}
                    onToggleChart={() => switchChart("intraday")}
                    notice={notice}
                />
            ) : (
                <StockChart
                    mode="intraday"
                    priceData={priceData}
                    symbol={symbol}
                    candleData={quote.candles}
                    newCandleData={newCandle}
                    onToggleChart={() => switchChart("main")}
                    notice={notice}
                />
            )}
        </div>
    );
}
