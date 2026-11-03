import { useEffect, useRef } from "react";
import {
    type IChartApi,
    type ISeriesApi,
    CandlestickSeries,
    type Time,
    type CandlestickData,
} from "lightweight-charts";
import type { Candle, Price } from "./types";
import { createBaseChart, isOffChart, toolbarButtonClass } from "./chart";
import { ChartHeader } from "./ChartHeader";

interface Chart {
    symbol: string;
    priceData: Price;
    candleData: Candle[];
    newCandleData: Candle;
    onToggleChart: (target: "main" | "intraday") => void;
    notice: string | null;
}

function IntradayChart({
    priceData,
    symbol,
    candleData,
    newCandleData,
    onToggleChart,
    notice,
}: Chart) {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const priceRef = useRef<HTMLDivElement>(null);
    const timeRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const chartSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

    useEffect(() => {
        if (!chartContainerRef.current || candleData.length === 0) return;

        function writeStatus(
            open: number,
            high: number,
            low: number,
            close: number,
        ) {
            if (!statusRef.current) return;
            statusRef.current.textContent = `O: ${open.toFixed(2)} H: ${high.toFixed(2)} L: ${low.toFixed(2)} C: ${close.toFixed(2)}`;
        }

        function getLatestStatus(): [number, number, number, number] {
            const lastCandle = candleData[candleData.length - 1];
            return [
                lastCandle.open,
                lastCandle.high,
                lastCandle.low,
                lastCandle.close,
            ];
        }

        const chart = createBaseChart(chartContainerRef.current, {
            fixLeftEdge: true,
            fixRightEdge: false,
            timeVisible: true,
        });

        chartRef.current = chart;

        const candleSeries = chart.addSeries(CandlestickSeries);

        chartSeriesRef.current = candleSeries;

        candleSeries.setData(candleData as unknown as CandlestickData<Time>[]);

        const [open, high, low, close] = getLatestStatus();
        writeStatus(open, high, low, close);

        chart.subscribeCrosshairMove((param) => {
            if (isOffChart(param)) {
                const [open, high, low, close] = getLatestStatus();
                writeStatus(open, high, low, close);
                return;
            }
            const candlePoint = param.seriesData.get(candleSeries) as
                Candle | undefined;
            if (!candlePoint) return;

            writeStatus(
                candlePoint.open,
                candlePoint.high,
                candlePoint.low,
                candlePoint.close,
            );
        });

        return () => {
            chart.remove();
            chartRef.current = null;
            chartSeriesRef.current = null;
        };
    }, [symbol, candleData]);

    useEffect(() => {
        if (priceRef.current && timeRef.current && priceData) {
            priceRef.current.textContent = ` • ${priceData["price"].toFixed(2)}`;
            timeRef.current.textContent = `  as of ${priceData.time}`;
        }
    }, [symbol, priceData]);

    useEffect(() => {
        if (!chartSeriesRef.current || !newCandleData) return;
        chartSeriesRef.current.update(
            newCandleData as unknown as CandlestickData<Time>,
        );
    }, [symbol, newCandleData]);

    return (
        <div className="relative border-[clamp(10px,2cqw,20px)] border-ctp-mantle rounded-xl w-[85vw] h-[85vh] outline-dotted outline-[clamp(2px,0.2cqw,3px)] outline-ctp-flamingo-600 @container">
            <ChartHeader
                symbol={symbol}
                priceRef={priceRef}
                timeRef={timeRef}
                statusRef={statusRef}
            >
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => chartRef.current?.timeScale().fitContent()}
                >
                    MAX
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => onToggleChart("main")}
                >
                    ⇄
                </button>
                {notice && (
                    <span className="bg-ctp-surface0/80 font-sans text-ctp-red-500 text-nowrap font-extralight px-2 py-0.5 rounded-md">
                        {notice}
                    </span>
                )}
            </ChartHeader>
            <div className="h-full" ref={chartContainerRef} />
        </div>
    );
}

export default IntradayChart;
