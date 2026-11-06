export const pageTitleClass = "text-2xl font-bold text-ctp-flamingo";

export const sectionTitleClass = "text-lg font-semibold text-ctp-flamingo";

export const linkClass =
    "text-base font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900";

export const panelClass =
    "rounded-2xl border border-ctp-surface0 bg-ctp-mantle shadow-xl";

export const inputBaseClass =
    "rounded-lg border border-ctp-surface1 bg-ctp-base text-sm font-light text-ctp-text focus:border-ctp-flamingo-900 focus:outline-none";

export const fieldClass = `${inputBaseClass} w-full px-3 py-2`;

export const primaryButtonClass =
    "rounded-lg bg-ctp-flamingo-500 font-semibold text-ctp-crust hover:bg-ctp-flamingo-700 disabled:opacity-50";

export const badgeBaseClass =
    "rounded-md bg-ctp-surface0/80 px-2 py-0.5 font-sans font-extralight";

export const errorTextClass = "text-ctp-red-500";

export const tableClass = "w-full text-left text-sm";

export const scrollAreaClass =
    "overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export function gainTextClass(value: number): string {
    return value < 0 ? "text-ctp-red-300" : "text-ctp-green-300";
}
