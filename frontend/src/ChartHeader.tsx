import type { Ref, ReactNode } from "react";
import { badgeBaseClass } from "./styles";

interface ChartHeaderProps {
    symbol: string;
    priceRef: Ref<HTMLDivElement>;
    timeRef: Ref<HTMLDivElement>;
    statusRef: Ref<HTMLDivElement>;
    children: ReactNode;
}
export function ChartHeader({
    symbol,
    priceRef,
    timeRef,
    statusRef,
    children,
}: ChartHeaderProps) {
    return (
        <div className="absolute top-0 left-0 z-10 flex flex-wrap items-stretch gap-1.5 max-w-full text-[clamp(12px,1cqw,18px)]">
            <div className="flex items-baseline bg-ctp-surface0/80 px-3 py-0.5 rounded-md font-sans text-ctp-flamingo-300">
                <div className="font-semibold">{symbol}</div>
                <div
                    className="whitespace-pre font-semibold"
                    ref={priceRef}
                ></div>
                <div
                    className="whitespace-pre text-[0.75em] font-extralight"
                    ref={timeRef}
                ></div>
            </div>
            <div
                className={`${badgeBaseClass} text-nowrap tabular-nums text-ctp-flamingo-300`}
                ref={statusRef}
            ></div>
            <div className="flex gap-1.5">{children}</div>
        </div>
    );
}
