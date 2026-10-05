import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from "react";
import MainChart from '../mainChart'

export const Route = createFileRoute('/quote/$symbol')({
    component: QuotePage,
})

interface Candle {
    time: string;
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
    time: string;
    price: number;
}

function QuotePage() {
    const { symbol: routeSymbol } = Route.useParams();
    const symbol = routeSymbol.toUpperCase();
    const [candleData, setCandleData] = useState<Candle[]>([]);
	const [volumeData, setVolumeData] = useState<Volume[]>([]);
    const [priceData, setPriceData] = useState<Price>();


	useEffect(() => {
		async function fetchData() {
            const response = await fetch(`/api/quote/${symbol}`);
            const quoteData = await response.json();
            setCandleData(quoteData[0][0]);
            setVolumeData(quoteData[0][1]);
            setPriceData(quoteData[1])
		}

		fetchData();
	}, [symbol]);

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


    return (
        <div className="text-ctp-text min-h-screen bg-ctp-base flex justify-center items-center ">
            {candleData.length === 0 ? "loading..." : <MainChart priceData={priceData!} symbol={symbol} candleData={candleData} volumeData={volumeData} />} 
        </div>
	)
}


