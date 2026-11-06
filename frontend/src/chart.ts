import { createChart, type IChartApi, type Time } from "lightweight-charts";
import { badgeBaseClass } from "./styles";

export const toolbarButtonClass = `${badgeBaseClass} text-[0.8em] text-ctp-flamingo-300`;

export const switchButtonClass =
    "rounded-md px-2 py-0.5 font-sans font-extralight text-[0.8em] bg-ctp-flamingo-500 text-ctp-crust hover:bg-ctp-flamingo-700";

export const noticeClass = `${badgeBaseClass} text-nowrap text-ctp-red-500`;

export const chartFrameClass =
    "relative border-[clamp(10px,2cqw,20px)] border-ctp-mantle rounded-xl w-[85vw] h-[85vh] outline-dotted outline-[clamp(2px,0.2cqw,3px)] outline-ctp-flamingo-600 @container";

export function createBaseChart(
    container: HTMLDivElement,
    timeScale: Record<string, unknown>,
): IChartApi {
    const eastern = (time: number, options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat("en-US", {
            timeZone: "America/Toronto",
            hourCycle: "h23",
            ...options,
        }).format(new Date(time * 1000));

    const chart = createChart(container, {
        autoSize: true,
        localization: {
            timeFormatter: (time: Time) =>
                typeof time === "number"
                    ? eastern(time, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                      })
                    : String(time),
        },
        layout: {
            textColor: "#cdd6f4",
            background: { color: "#181825" },
        },
        grid: {
            vertLines: { color: "#45475a", style: 4 },
            horzLines: { color: "#45475a", style: 4 },
        },
        timeScale: {
            ...timeScale,
            tickMarkFormatter: (time: Time) =>
                typeof time === "number"
                    ? eastern(time, { hour: "2-digit", minute: "2-digit" })
                    : null,
        },
    });

    chart.priceScale("right").applyOptions({
        scaleMargins: { top: 0.1, bottom: 0.1 },
    });

    return chart;
}
export function isOffChart(param: {
    point?: { x: number; y: number };
    time?: unknown;
}): boolean {
    return (
        param.point === undefined ||
        !param.time ||
        param.point.x < 0 ||
        param.point.y < 0
    );
}
