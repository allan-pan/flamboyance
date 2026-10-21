import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TRADES } from "../endpoints";

export const Route = createFileRoute("/acb")({
    component: AcbPage,
});

interface Sale {
    trade_date: string;
    symbol: string;
    currency: string;
    quantity: string;
    proceeds: string;
    acb: string;
    commission: string;
    gain: string;
}

function show(value: string | null, digits: number): string {
    return value === null ? "—" : Number(value).toFixed(digits);
}

function AcbPage() {
    const navigate = useNavigate();
    const [years, setYears] = useState<number[]>([]);
    const [year, setYear] = useState<number | null>(null);
    const [sales, setSales] = useState<Sale[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        async function loadYears() {
            try {
                const res = await fetch(`${TRADES}/acb/years`);
                if (res.status === 401) {
                    navigate({ to: "/login" });
                    return;
                }
                if (!res.ok) throw new Error(String(res.status));
                const list: number[] = await res.json();
                setYears(list);
                setYear(list[list.length - 1]);
            } catch {
                setError("couldnt load years");
            }
        }
        loadYears();
    }, [navigate]);

    useEffect(() => {
        if (year === null) return;
        let stillCurrent = true;
        setSales(null);
        async function loadSummary() {
            try {
                const res = await fetch(`${TRADES}/acb/summary?year=${year}`);
                if (res.status === 401) {
                    navigate({ to: "/login" });
                    return;
                }
                if (!res.ok) throw new Error(String(res.status));
                const data: Sale[] = await res.json();
                if (stillCurrent) setSales(data);
            } catch {
                if (stillCurrent) setError("couldnt load sales");
            }
        }
        loadSummary();
        return () => {
            stillCurrent = false;
        };
    }, [year, navigate]);

    const cents = (value: string) => Math.round(Number(value) * 100);
    const dollars = (total: number) => (total / 100).toFixed(2);

    const totals = (sales ?? []).reduce(
        (sum, sale) => ({
            proceeds: sum.proceeds + cents(sale.proceeds),
            acb: sum.acb + cents(sale.acb),
            commission: sum.commission + cents(sale.commission),
            gain: sum.gain + cents(sale.gain),
        }),
        { proceeds: 0, acb: 0, commission: 0, gain: 0 },
    );

    return (
        <div className="flex min-h-screen flex-col items-center px-4 py-25 text-ctp-text">
            <Link
                to="/me"
                className="absolute top-0 left-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900"
            >
                ← portfolio
            </Link>
            <div className="w-full max-w-4xl space-y-6">
                <header className="flex items-center justify-between">
                    <h1 className="text-2xl font-bold text-ctp-flamingo">
                        acb
                    </h1>
                    <select
                        value={year ?? ""}
                        onChange={(e) => setYear(Number(e.target.value))}
                        className="text-sm rounded-lg border border-ctp-surface1 bg-ctp-base px-2 py-1 text-ctp-text"
                    >
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>
                </header>

                {error && <p className="text-red-500">{error}</p>}

                {error ? null : sales === null ? (
                    <p className="text-ctp-text justify-center items-center">
                        loading..
                    </p>
                ) : sales.length === 0 ? (
                    <p className="text-ctp-text justify-center items-center">
                        no sales in {year}
                    </p>
                ) : (
                    <div className="max-h-[70vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="sticky top-0 z-10 bg-ctp-base">
                                <tr className="border-b border-ctp-surface1">
                                    <th className="py-2">date</th>
                                    <th>symbol</th>
                                    <th className="text-right">shares</th>
                                    <th className="text-right">proceeds</th>
                                    <th className="text-right">acb</th>
                                    <th className="text-right">outlays</th>
                                    <th className="text-right">net</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.map((sale, index) => (
                                    <tr
                                        key={`${sale.trade_date}-${sale.symbol}-${index}`}
                                        className="border-b border-ctp-surface0"
                                    >
                                        <td className="py-2">
                                            {sale.trade_date}
                                        </td>
                                        <td className="font-semibold">
                                            {sale.symbol}
                                        </td>
                                        <td className="text-right">
                                            {show(sale.quantity, 4)}
                                        </td>
                                        <td className="text-right">
                                            {show(sale.proceeds, 2)}
                                        </td>
                                        <td className="text-right">
                                            {show(sale.acb, 2)}
                                        </td>
                                        <td className="text-right">
                                            {show(sale.commission, 2)}
                                        </td>
                                        <td
                                            className={`text-right ${Number(sale.gain) < 0 ? "text-ctp-red-300" : "text-ctp-green-300"}`}
                                        >
                                            {show(sale.gain, 2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="sticky bottom-0 z-10 text-right bg-ctp-base border-ctp-base border-t-3">
                                <tr className="text-right">
                                    <td></td>
                                    <td></td>
                                    <td className="shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)]">
                                        totals
                                    </td>
                                    <td className="shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)]">
                                        {dollars(totals.proceeds)}
                                    </td>
                                    <td className="shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)]">
                                        {dollars(totals.acb)}
                                    </td>
                                    <td className="shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)]">
                                        {dollars(totals.commission)}
                                    </td>
                                    <td
                                        className={`shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)] ${totals.gain < 0 ? "text-ctp-red-300" : "text-ctp-green-300"}`}
                                    >
                                        {dollars(totals.gain)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
