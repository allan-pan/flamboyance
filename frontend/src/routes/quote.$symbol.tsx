import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from "react";
import MainChart from '../mainChart'
import IntradayChart from '../intradayChart'

export const Route = createFileRoute('/quote/$symbol')({
    component: QuotePage,
})

interface Candle {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
}

interface Volume{
    time: string;
    value: number;
}

interface Price {
    time: number;
    price: number;
}

function QuotePage() {
    const { symbol: routeSymbol } = Route.useParams();
    const symbol = routeSymbol.toUpperCase();
    const [candleData, setCandleData] = useState<Candle[]>([]);
	const [volumeData, setVolumeData] = useState<Volume[]>([]);
    const [priceData, setPriceData] = useState<Price>();
    const [newCandle, setNewCandle] = useState<Candle>();
    const [activeChart, setActiveChart] = useState('main');


    const updateCandle = (candle: Candle): void => {
        setNewCandle(candle);
    }

	useEffect(() => {
		async function fetchData() {
            const endpoint = (activeChart === 'main') ? `/api/quote/${symbol}` : `/api/quoteid/${symbol}`;
            const response = await fetch(endpoint)
            const quoteData = await response.json();
            if (activeChart === 'main') {
                const [[candle, volume], price] = quoteData;
                setCandleData(candle);
                setVolumeData(volume);
                setPriceData(price);
            } else {
                const [candle, price] = quoteData;
                setCandleData(candle);
                setPriceData(price)
            }            
		}
		fetchData();
	}, [symbol, activeChart]);

    useEffect(() => {
        const eventSource = new EventSource(`/api/price/${symbol}`);

        eventSource.onmessage = (event) => {
            const price: Price = JSON.parse(event.data);
            setPriceData(price);
        };

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    useEffect(() => {
        const eventSource = new EventSource(`/api/idcandles/${symbol}`);

        eventSource.onmessage = (event) => {
            const candle: Candle = JSON.parse(event.data);
            updateCandle(candle);
        };

        return () => {
            eventSource.close();
        };
    }, [symbol]);

    return (
        <div className="text-ctp-text min-h-screen bg-ctp-base flex justify-center items-center ">
            {candleData.length === 0 ? ("loading...") : activeChart === 'main' ? (
                <MainChart priceData={priceData!} symbol={symbol} candleData={candleData} volumeData={volumeData} onToggleChart={() => setActiveChart('intraday')} />
            ) : (
                <IntradayChart priceData={priceData!} symbol={symbol} candleData={candleData} newCandleData={newCandle!} onToggleChart={() => setActiveChart('main')} />
            )}
        </div>
	)
}


