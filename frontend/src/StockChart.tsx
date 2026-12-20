import { useEffect, useRef } from "react";
import {
    type CandlestickData,
    CandlestickSeries,
    HistogramSeries,
    type IChartApi,
    type ISeriesApi,
    type Time,
} from "lightweight-charts";
import type { Candle, Price, Volume } from "./types";
import {
    chartFrameClass,
    createBaseChart,
    isOffChart,
    noticeClass,
    switchButtonClass,
    toolbarButtonClass,
} from "./chart";
import { ChartHeader } from "./ChartHeader";

type StockChartProps = {
    symbol: string;
    priceData?: Price;
    candleData: Candle[];
    onToggleChart: () => void;
    notice: string | null;
} & (
    | { mode: "main"; volumeData: Volume[] }
    | { mode: "intraday"; newCandleData?: Candle }
);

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

const MAIN_TIMEFRAMES: readonly { label: string; seconds: () => number }[] = [
    { label: "1M", seconds: () => 2_628_000 },
    { label: "3M", seconds: () => 7_884_000 },
    { label: "6M", seconds: () => 15_768_000 },
    { label: "YTD", seconds: calcYTD },
    { label: "1Y", seconds: () => 31_536_000 },
    { label: "5Y", seconds: () => 157_680_000 },
];

const INTRADAY_TIMEFRAMES: readonly { label: string; seconds: () => number }[] = [
    { label: "15m", seconds: () => 900 },
    { label: "30m", seconds: () => 1_800 },
    { label: "1H", seconds: () => 3_600 },
    { label: "4H", seconds: () => 14_400 },
];

function StockChart(props: StockChartProps) {
    const { symbol, priceData, candleData, onToggleChart, notice } = props;
    const volumeData = props.mode === "main" ? props.volumeData : undefined;
    const newCandleData =
        props.mode === "intraday" ? props.newCandleData : undefined;
    const isIntraday = props.mode === "intraday";

    const chartContainerRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
    const latestCandleTimeRef = useRef<number | null>(null);

    function changeTimeframe(timeframe: number) {
        if (!chartRef.current) return;

        if (isIntraday) {
            const firstTime = candleData[0]?.time;
            const lastTime = latestCandleTimeRef.current;
            if (typeof firstTime !== "number" || typeof lastTime !== "number")
                return;
            const from = Math.max(firstTime, lastTime - timeframe);
            if (from >= lastTime) {
                chartRef.current.timeScale().fitContent();
                return;
            }
            chartRef.current.timeScale().setVisibleRange({
                from: from as Time,
                to: lastTime as Time,
            });
            return;
        }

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
            (!isIntraday && (!volumeData || volumeData.length === 0))
        )
            return;

        function writeStatus(candle: Candle, volume?: number) {
            if (!statusRef.current) return;
            const ohlc = `O: ${candle.open.toFixed(2)} H: ${candle.high.toFixed(2)} L: ${candle.low.toFixed(2)} C: ${candle.close.toFixed(2)}`;
            statusRef.current.textContent =
                volume !== undefined ? `${ohlc} V: ${formatNumber(volume)}` : ohlc;
        }

        function writeLatestStatus() {
            const lastCandle = candleData[candleData.length - 1];
            const lastVolume = volumeData?.[volumeData.length - 1]?.value;
            writeStatus(lastCandle, lastVolume);
        }

        const chart = createBaseChart(
            chartContainerRef.current,
            isIntraday
                ? { fixLeftEdge: true, fixRightEdge: false, timeVisible: true }
                : { fixLeftEdge: true, fixRightEdge: true },
        );

        chartRef.current = chart;

        const candleSeries = chart.addSeries(CandlestickSeries);
        candleSeriesRef.current = candleSeries;
        candleSeries.setData(candleData as unknown as CandlestickData<Time>[]);
        const lastTime = candleData[candleData.length - 1]?.time;
        latestCandleTimeRef.current =
            typeof lastTime === "number" ? lastTime : null;

        let volumeSeries: ISeriesApi<"Histogram"> | null = null;
        if (volumeData) {
            volumeSeries = chart.addSeries(HistogramSeries, {
                priceScaleId: "",
                priceFormat: { type: "volume" },
            });
            volumeSeries.priceScale().applyOptions({
                scaleMargins: { top: 0.95, bottom: 0 },
            });
            volumeSeries.setData(
                volumeData as unknown as { time: Time; value: number }[],
            );
        }

        writeLatestStatus();

        chart.subscribeCrosshairMove((param) => {
            if (isOffChart(param)) {
                writeLatestStatus();
                return;
            }
            const candlePoint = param.seriesData.get(candleSeries) as
                | Candle
                | undefined;
            if (!candlePoint) return;

            if (volumeSeries) {
                const volumePoint = param.seriesData.get(volumeSeries) as
                    | Volume
                    | undefined;
                if (!volumePoint) return;
                writeStatus(candlePoint, volumePoint.value);
            } else {
                writeStatus(candlePoint);
            }
        });

        return () => {
            chart.remove();
            chartRef.current = null;
            candleSeriesRef.current = null;
        };
    }, [symbol, isIntraday, candleData, volumeData]);

    useEffect(() => {
        if (!isIntraday || !candleSeriesRef.current || !newCandleData) return;
        candleSeriesRef.current.update(
            newCandleData as unknown as CandlestickData<Time>,
        );
        if (typeof newCandleData.time === "number") {
            latestCandleTimeRef.current = newCandleData.time;
        }
    }, [symbol, isIntraday, newCandleData]);

    const timeframes = isIntraday ? INTRADAY_TIMEFRAMES : MAIN_TIMEFRAMES;

    return (
        <div className={chartFrameClass}>
            <ChartHeader
                symbol={symbol}
                priceData={priceData}
                statusRef={statusRef}
            >
                {timeframes.map(({ label, seconds }) => (
                    <button
                        key={label}
                        className={toolbarButtonClass}
                        type="button"
                        onClick={() => changeTimeframe(seconds())}
                    >
                        {label}
                    </button>
                ))}
                <button
                    className={toolbarButtonClass}
                    type="button"
                    onClick={() => chartRef.current?.timeScale().fitContent()}
                >
                    MAX
                </button>
                <button
                    className={switchButtonClass}
                    type="button"
                    onClick={onToggleChart}
                >
                    ⇄
                </button>
                {notice && <span className={noticeClass}>{notice}</span>}
            </ChartHeader>
            <div className="h-full" ref={chartContainerRef} />
        </div>
    );
}

export default StockChart;
