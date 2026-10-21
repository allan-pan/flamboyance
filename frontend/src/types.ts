export interface Candle {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
}

export interface Volume {
    time: string;
    value: number;
}

export interface Price {
    time: number;
    price: number;
}
