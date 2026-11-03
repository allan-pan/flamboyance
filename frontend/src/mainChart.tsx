import { useEffect, useRef } from "react";
import {
    type IChartApi,
    CandlestickSeries,
    HistogramSeries,
    type Time,
} from "lightweight-charts";
import type { Candle, Volume, Price } from "./types";
import { createBaseChart, isOffChart, toolbarButtonClass } from "./chart";
import { ChartHeader } from "./ChartHeader";

interface Chart {
    symbol: string;
    priceData: Price;
    candleData: Candle[];
    volumeData: Volume[];
    onToggleChart: (target: "main" | "intraday") => void;
    notice: string | null;
}

const formatNumber = (value: number): string =>
    new Intl.NumberFormat("en", {
        notation: "compact",
        roundingMode: "trunc",
        maximumFractionDigits: 1,
    }).format(value);

const calcYTD = (): number => {
    const now = new Date();
    const ytd = new Date(now.getFullYear(), 0, 1);
    return Math.floor((+now - +ytd) / 1000);
};

function MainChart({
    priceData,
    symbol,
    candleData,
    volumeData,
    onToggleChart,
    notice,
}: Chart) {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const priceRef = useRef<HTMLDivElement>(null);
    const timeRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);

    function changeTimeframe(timeframe: number) {
        if (!chartRef.current) return;

        const now = Math.floor(Date.now() / 1000);
        chartRef.current.timeScale().setVisibleRange({
            from: (now - timeframe) as Time,
            to: now as Time,
        });
    }

    useEffect(() => {
        if (
            !chartContainerRef.current ||
            candleData.length === 0 ||
            volumeData.length === 0
        )
            return;

        function writeStatus(
            open: number,
            high: number,
            low: number,
            close: number,
            volume: number,
        ) {
            if (!statusRef.current) return;
            statusRef.current.textContent = `O: ${open.toFixed(2)} H: ${high.toFixed(2)} L: ${low.toFixed(2)} C: ${close.toFixed(2)} V: ${formatNumber(volume)}`;
        }

        function getLatestStatus(): [number, number, number, number, number] {
            const lastCandle = candleData[candleData.length - 1];
            const lastVolume = volumeData[volumeData.length - 1];
            return [
                lastCandle.open,
                lastCandle.high,
                lastCandle.low,
                lastCandle.close,
                lastVolume.value,
            ];
        }

        const chart = createBaseChart(chartContainerRef.current, {
            fixLeftEdge: true,
            fixRightEdge: true,
        });

        chartRef.current = chart;

        const candleSeries = chart.addSeries(CandlestickSeries);
        const volumeSeries = chart.addSeries(HistogramSeries, {
            priceScaleId: "",
            priceFormat: { type: "volume" },
        });

        volumeSeries.priceScale().applyOptions({
            scaleMargins: {
                top: 0.95,
                bottom: 0,
            },
        });

        candleSeries.setData(
            candleData as unknown as {
                time: Time;
                open: number;
                high: number;
                low: number;
                close: number;
            }[],
        );
        volumeSeries.setData(
            volumeData as unknown as { time: Time; value: number }[],
        );

        const [open, high, low, close, volume] = getLatestStatus();
        writeStatus(open, high, low, close, volume);

        chart.subscribeCrosshairMove((param) => {
            if (isOffChart(param)) {
                const [open, high, low, close, volume] = getLatestStatus();
                writeStatus(open, high, low, close, volume);
                return;
            }
            const candlePoint = param.seriesData.get(candleSeries) as
                Candle | undefined;
            const volumePoint = param.seriesData.get(volumeSeries) as
                Volume | undefined;
            if (!candlePoint || !volumePoint) return;

            writeStatus(
                candlePoint.open,
                candlePoint.high,
                candlePoint.low,
                candlePoint.close,
                volumePoint.value,
            );
        });

        return () => {
            chart.remove();
            chartRef.current = null;
        };
    }, [symbol, candleData, volumeData]);

    useEffect(() => {
        if (priceRef.current && timeRef.current && priceData) {
            priceRef.current.textContent = ` • ${priceData["price"].toFixed(2)}`;
            timeRef.current.textContent = `  as of ${priceData.time}`;
        }
    }, [symbol, priceData]);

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
                    onClick={() => changeTimeframe(2628000)}
                >
                    1M
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => changeTimeframe(7884000)}
                >
                    3M
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => changeTimeframe(15768000)}
                >
                    6M
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => changeTimeframe(calcYTD())}
                >
                    YTD
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => changeTimeframe(31536000)}
                >
                    1Y
                </button>
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => changeTimeframe(157680000)}
                >
                    5Y
                </button>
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
                    onClick={() => onToggleChart("intraday")}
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

export default MainChart;
