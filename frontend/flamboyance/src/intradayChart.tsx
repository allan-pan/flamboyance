import { useEffect, useRef } from 'react'
import { createChart, type ISeriesApi, CandlestickSeries, type Time, type CandlestickData} from 'lightweight-charts';

interface Candle {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
}

interface Chart {
    symbol: string;
    priceData: Price;
    candleData: Candle[];
    newCandleData: Candle;
    onToggleChart: Function;
}

interface Price {
    time: number;
    price: number;
}

function IntradayChart({ priceData, symbol, candleData, newCandleData, onToggleChart }: Chart) {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const priceRef = useRef<HTMLDivElement>(null);
    const timeRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
    const chartSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
    
    useEffect(() => {
        if(!chartContainerRef.current || candleData.length === 0) return;

        function writeStatus(open: number, high: number, low: number, close: number) {
            if (!statusRef.current) return;
            statusRef.current.textContent = `O: ${open.toFixed(2)} H: ${high.toFixed(2)} L: ${low.toFixed(2)} C: ${close.toFixed(2)}`;
        }

        function getLatestStatus(): [number, number, number, number] { // | undefined 
            const lastCandle = candleData[candleData.length - 1];
            return[lastCandle.open, lastCandle.high, lastCandle.low, lastCandle.close];
        }

        const chart = createChart(chartContainerRef.current, { 
            autoSize: true,
            layout: { 
                attributionLogo: false, 
                textColor: "#cdd6f4",
                background: { color: "#181825" }, 
            },
            grid: {
                vertLines: { color: "#45475a", style: 4 },
                horzLines: { color: "#45475a", style: 4 },
            },
            timeScale: {
                fixLeftEdge: true,
                fixRightEdge: false,
                timeVisible: true
            },
        });

        chartRef.current = chart;

        const candleSeries = chart.addSeries(CandlestickSeries);

        chartSeriesRef.current = candleSeries;

        chart.priceScale('right').applyOptions({
            scaleMargins: {
                top: 0.1,
                bottom: 0.1,
            }
        })

        candleSeries.setData(candleData as unknown as CandlestickData<Time>[]);
        
        const [open, high, low, close] = getLatestStatus();
        writeStatus(open, high, low, close);
            
        chart.subscribeCrosshairMove(param => {
            if ( param.point === undefined || !param.time || param.point.x < 0 || param.point.y < 0 ) {
                const [open, high, low, close] = getLatestStatus();
                writeStatus(open, high, low, close);
                return;
            }
            const candlePoint = param.seriesData.get(candleSeries) as Candle | undefined;
            if ( (!candlePoint)) return;

            writeStatus(candlePoint.open, candlePoint.high, candlePoint.low, candlePoint.close);
        });
        
        return () => {
            chart.remove();
            chartRef.current = null;
            chartSeriesRef.current = null; 
        };
    }, [symbol, candleData]);

    useEffect(() => {        
        if ((priceRef.current) && (timeRef.current) && priceData) {
            priceRef.current.textContent = ` • ${priceData["price"].toFixed(2)}`;
            timeRef.current.textContent =  `  as of ${priceData.time}`;
        };
    }, [symbol, priceData])

    useEffect(() => {
        if (!chartSeriesRef.current || !newCandleData) return;
        chartSeriesRef.current.update(newCandleData as unknown as CandlestickData<Time>);
    }, [symbol, newCandleData])

    return (
        <div className="relative border-[clamp(10px,2cqw,20px)] border-ctp-mantle rounded-xl w-[85vw] h-[85vh] outline-dotted outline-[clamp(2px,0.2cqw,3px)] outline-ctp-flamingo-600 @container">             
            <div className="absolute top-0 left-0 z-10 flex flex-wrap items-stretch gap-1.5 max-w-full text-[clamp(12px,1cqw,18px)]"> 
                <div className="flex items-baseline bg-ctp-surface0/80 px-3 py-0.5 rounded-md font-sans text-ctp-flamingo-300"> 
                    <div className="font-semibold">{symbol}</div> 
                    <div className="whitespace-pre font-semibold" ref={priceRef}></div> 
                    <div className="whitespace-pre text-[0.75em] font-extralight" ref={timeRef}></div> 
                </div> 
                <div className="bg-ctp-surface0/80 font-sans text-ctp-flamingo-300 text-nowrap font-extralight px-2 py-0.5 rounded-md" ref={statusRef}></div> 
                <div className="flex gap-1.5">
                    <button className="bg-ctp-surface0/80 text-[0.8em] font-sans text-ctp-flamingo-300 font-extralight px-2 py-0.5 rounded-md" type="button" onClick={() => chartRef.current?.timeScale().fitContent()}>MAX</button>
                    <button className="bg-ctp-surface0/80 text-[0.8em] font-sans text-ctp-flamingo-300 font-extralight px-2 py-0.5 rounded-md" type="button" onClick={() => onToggleChart('main')}>⇄</button>
                </div>
            </div>
            <div className="h-full" ref={chartContainerRef} /> 
        </div>
    )
}

export default IntradayChart;
