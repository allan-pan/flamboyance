import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import MainChart from "../mainChart";
import IntradayChart from "../intradayChart";
import type { Candle, Volume, Price } from "../types";
import { BASE } from "../endpoints";

export const Route = createFileRoute("/quote/$symbol")({
    component: QuotePage,
});

function QuotePage() {
    const { symbol: routeSymbol } = Route.useParams();
    const symbol = routeSymbol.toUpperCase();
    const [candleData, setCandleData] = useState<Candle[]>([]);
    const [volumeData, setVolumeData] = useState<Volume[]>([]);
    const [priceData, setPriceData] = useState<Price>();
    const [newCandle, setNewCandle] = useState<Candle>();
    const [activeChart, setActiveChart] = useState("main");

    const updateCandle = (candle: Candle): void => {
        setNewCandle(candle);
    };

    useEffect(() => {
        async function fetchData() {
            const endpoint =
                activeChart === "main"
                    ? `${BASE}/quote/${symbol}`
                    : `${BASE}/quoteid/${symbol}`;
            const response = await fetch(endpoint);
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

        eventSource.onmessage = (event) => {
            const price: Price = JSON.parse(event.data);
            setPriceData(price);
        };
        eventSource.addEventListener("closed", () => eventSource.close());

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    useEffect(() => {
        const eventSource = new EventSource(`${BASE}/idcandles/${symbol}`);

        eventSource.onmessage = (event) => {
            const candle: Candle = JSON.parse(event.data);
            updateCandle(candle);
        };
        eventSource.addEventListener("closed", () => eventSource.close());

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    return (
        <div className="text-ctp-text min-h-screen bg-ctp-base flex justify-center items-center ">
            {candleData.length === 0 ? (
                "loading..."
            ) : activeChart === "main" ? (
                <MainChart
                    priceData={priceData!}
                    symbol={symbol}
                    candleData={candleData}
                    volumeData={volumeData}
                    onToggleChart={() => setActiveChart("intraday")}
                />
            ) : (
                <IntradayChart
                    priceData={priceData!}
                    symbol={symbol}
                    candleData={candleData}
                    newCandleData={newCandle!}
                    onToggleChart={() => setActiveChart("main")}
                />
            )}
        </div>
    );
}
