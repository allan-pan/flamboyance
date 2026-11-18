interface Identified {
    id: string;
}

export const demoOverlay: {
    trades: Identified[];
    deletedTradeIds: string[];
    splits: Identified[];
    deletedSplitIds: string[];
} = {
    trades: [],
    deletedTradeIds: [],
    splits: [],
    deletedSplitIds: [],
};

export const DEMO_OVERLAY_HEADER = "X-Demo-Overlay";

export function demoOverlayHeader(): string {
    return encodeURIComponent(JSON.stringify(demoOverlay));
}
