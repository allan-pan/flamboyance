import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import MainChart from "../mainChart";
import IntradayChart from "../intradayChart";
import type { Candle, Volume, Price } from "../types";
import { BASE } from "../endpoints";
import { CornerLink } from "../CornerLink";

export const Route = createFileRoute("/quote/$symbol")({
    component: QuotePage,
});

const CONNECT_ERROR = "could not connect to yfinance";

function QuotePage() {
    const { symbol: routeSymbol } = Route.useParams();
    const symbol = routeSymbol.toUpperCase();
    const [candleData, setCandleData] = useState<Candle[]>([]);
    const [volumeData, setVolumeData] = useState<Volume[]>([]);
    const [priceData, setPriceData] = useState<Price>();
    const [newCandle, setNewCandle] = useState<Candle>();
    const [activeChart, setActiveChart] = useState("main");
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [invalidSymbol, setInvalidSymbol] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    const updateCandle = (candle: Candle): void => {
        setNewCandle(candle);
    };

    useEffect(() => {
        async function fetchData() {
            const endpoint =
                activeChart === "main"
                    ? `${BASE}/quote/${symbol}`
                    : `${BASE}/quoteid/${symbol}`;
            let response: Response;
            try {
                response = await fetch(endpoint);
            } catch {
                setQuoteError(CONNECT_ERROR);
                return;
            }
            if (!response.ok) {
                if (response.status === 404) {
                    setInvalidSymbol(true);
                } else {
                    setQuoteError(
                    response.status === 429 ? "too many requests" : CONNECT_ERROR,
                );
                }
                return;
            }
            setQuoteError(null);
            setInvalidSymbol(false);
            const quoteData = await response.json();
            if (activeChart === "main") {
                const [[candle, volume], price] = quoteData;
                setCandleData(candle);
                setVolumeData(volume);
                setPriceData(price);
            } else {
                const [candle, price] = quoteData;
                setCandleData(candle);
                setPriceData(price);
            }
        }
        fetchData();
    }, [symbol, activeChart]);

    useEffect(() => {
        const eventSource = new EventSource(`${BASE}/price/${symbol}`);
        eventSource.onopen = () => setNotice(null);
        eventSource.onerror = () => setNotice("could not connect to yfinance");

        eventSource.onmessage = (event) => {
            const price: Price = JSON.parse(event.data);
            setPriceData(price);
        };
        eventSource.addEventListener("closed", (event) => {
            setNotice((event as MessageEvent).data);
            eventSource.close();
        });

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    useEffect(() => {
        const eventSource = new EventSource(`${BASE}/idcandles/${symbol}`);
        eventSource.onopen = () => setNotice(null);
        eventSource.onerror = () => setNotice("could not connect to yfinance");

        eventSource.onmessage = (event) => {
            const candle: Candle = JSON.parse(event.data);
            updateCandle(candle);
        };
        eventSource.addEventListener("closed", (event) => {
            setNotice((event as MessageEvent).data);
            eventSource.close();
        });

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    return (
        <div className="text-ctp-text min-h-screen bg-ctp-base flex justify-center items-center ">
            <CornerLink to="/" side="left">
                ← home
            </CornerLink>
            {invalidSymbol ? (
                <span className="text-ctp-red-500">invalid symbol</span>
            ) : quoteError ? (
                <span className="text-ctp-red-500">{quoteError}</span>
            ) : candleData.length === 0 ? (
                "loading..."
            ) : activeChart === "main" ? (
                <MainChart
                    priceData={priceData!}
                    symbol={symbol}
                    candleData={candleData}
                    volumeData={volumeData}
                    onToggleChart={() => setActiveChart("intraday")}
                    notice={notice}
                />
            ) : (
                <IntradayChart
                    priceData={priceData!}
                    symbol={symbol}
                    candleData={candleData}
                    newCandleData={newCandle!}
                    onToggleChart={() => setActiveChart("main")}
                    notice={notice}
                />
            )}
        </div>
    );
}
