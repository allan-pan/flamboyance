import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TRADES } from "../endpoints";
import { CornerLink } from "../CornerLink";
import {
    errorTextClass,
    gainTextClass,
    inputBaseClass,
    pageTitleClass,
    scrollAreaClass,
    tableClass,
} from "../styles";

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

const totalCellClass = "shadow-[0_-1px_0_0_var(--color-ctp-flamingo-400)]";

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
            <CornerLink to="/me" side="left">
                ← portfolio
            </CornerLink>
            <div className="w-full max-w-4xl space-y-6">
                <header className="flex items-center justify-between">
                    <h1 className={pageTitleClass}>acb</h1>
                    <select
                        value={year ?? ""}
                        onChange={(e) => setYear(Number(e.target.value))}
                        className={`${inputBaseClass} px-2 py-1`}
                    >
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>
                </header>

                {error && <p className={errorTextClass}>{error}</p>}

                {error ? null : sales === null ? (
                    <p className="text-ctp-text">loading..</p>
                ) : sales.length === 0 ? (
                    <p className="text-ctp-text">no sales in {year}</p>
                ) : (
                    <div className={`max-h-[70vh] ${scrollAreaClass}`}>
                        <table className={tableClass}>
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
                                        <td className={`text-right ${gainTextClass(Number(sale.gain))}`}>
                                            {show(sale.gain, 2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="sticky bottom-0 z-10 text-right bg-ctp-base border-ctp-base border-t-3">
                                <tr className="text-right">
                                    <td></td>
                                    <td></td>
                                    <td className={totalCellClass}>totals</td>
                                    <td className={totalCellClass}>
                                        {dollars(totals.proceeds)}
                                    </td>
                                    <td className={totalCellClass}>
                                        {dollars(totals.acb)}
                                    </td>
                                    <td className={totalCellClass}>
                                        {dollars(totals.commission)}
                                    </td>
                                    <td className={`${totalCellClass} ${gainTextClass(totals.gain)}`}>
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
