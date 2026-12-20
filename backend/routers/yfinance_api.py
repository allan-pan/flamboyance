import asyncio
import math
import os
import threading
import time
from collections import OrderedDict, deque
from collections.abc import AsyncIterator, Iterable
from contextlib import asynccontextmanager
from datetime import datetime
from decimal import Decimal
from typing import TypedDict
from zoneinfo import ZoneInfo

import pandas as pd
import yfinance as yf
from demo_seed_data import SEED_PRICES

YAHOO_CALLS_PER_MINUTE = int(os.environ.get("YAHOO_CALLS_PER_MINUTE", "15"))
STREAM_SECONDS = int(os.environ.get("STREAM_SECONDS", "180"))
WINDOW_SECONDS = 60


class YahooRateLimited(Exception):
    """yahoo call budget used up"""

    def __init__(self, retry_after: int):
        super().__init__("demo limit reached")
        self.retry_after = retry_after


_call_times: deque[float] = deque()
_budget_lock = threading.Lock()


def spend_yahoo_call() -> None:
    now = time.monotonic()
    with _budget_lock:
        while _call_times and now - _call_times[0] >= WINDOW_SECONDS:
            _call_times.popleft()
        if len(_call_times) >= YAHOO_CALLS_PER_MINUTE:
            wait = WINDOW_SECONDS - (now - _call_times[0])
            raise YahooRateLimited(max(1, math.ceil(wait)))
        _call_times.append(now)


class InvalidSymbol(Exception):
    """yfinance has no history for the symbol"""


def _latest_price(ticker: yf.Ticker, data: pd.DataFrame) -> float | None:
    price = ticker.history_metadata.get("regularMarketPrice")
    if price is None or not math.isfinite(price):
        if "Close" in data.columns:
            closes = data["Close"].dropna()
            price = float(closes.iloc[-1]) if not closes.empty else None
        else:
            price = None
    if price is not None and not math.isfinite(price):
        return None
    return price


def fetch_historical_data(symbol):
    spend_yahoo_call()
    ticker = yf.Ticker(symbol)

    historical_data = ticker.history(period="max", interval="1d")
    if historical_data.empty:
        raise InvalidSymbol(symbol)
    historical_data = historical_data.dropna(subset=["Open", "High", "Low", "Close"])

    current_price = {
        "price": _latest_price(ticker, historical_data),
        "time": datetime.now(ZoneInfo("America/Toronto")).strftime("%B %d at %H:%M:%S"),
    }

    return [parse_historical_data(historical_data), current_price]


def parse_historical_data(historical_data):
    historical_data = historical_data.reset_index()
    if "Date" in historical_data.columns:
        historical_data["time"] = historical_data["Date"].dt.strftime("%Y-%m-%d")

    historical_data.columns = historical_data.columns.str.lower()
    historical_data = historical_data.rename(columns={"volume": "value"})

    volume_data = historical_data[["time", "value"]]
    candle_data = historical_data[["time", "open", "high", "low", "close"]]

    return [
        candle_data.to_dict(orient="records"),
        volume_data.to_dict(orient="records"),
    ]


def fetch_intraday_data(symbol):
    spend_yahoo_call()
    ticker = yf.Ticker(symbol)

    intraday_data = ticker.history(period="1d", interval="1m", prepost=True)
    current_price = {
        "price": _latest_price(ticker, intraday_data),
        "time": datetime.now(ZoneInfo("America/Toronto")).strftime("%B %d at %H:%M:%S"),
    }

    return [parse_intraday_data(intraday_data), current_price]


def parse_intraday_data(intraday_data):
    intraday_data = intraday_data.reset_index()
    if "Datetime" in intraday_data.columns:
        intraday_data["time"] = (
            pd.to_datetime(intraday_data["Datetime"], utc=True)
            .dt.as_unit("s")
            .astype("int64")
        )
    intraday_data.columns = intraday_data.columns.str.lower()

    window = 20
    threshold = 0.023

    rolling_median_high = (
        intraday_data["high"].rolling(window=window, min_periods=1).median()
    )
    rolling_median_low = (
        intraday_data["low"].rolling(window=window, min_periods=1).median()
    )

    rolling_baseline = (
        intraday_data["close"].rolling(window=window, min_periods=1).median()
    )

    dev_high = (intraday_data["high"] - rolling_baseline).abs() / rolling_baseline
    dev_low = (intraday_data["low"] - rolling_baseline).abs() / rolling_baseline

    is_high_outlier = dev_high > threshold
    is_low_outlier = dev_low > threshold

    intraday_data.loc[is_high_outlier, "high"] = rolling_median_high
    intraday_data.loc[is_low_outlier, "low"] = rolling_median_low

    intraday_data["high"] = intraday_data[["high", "open", "close"]].max(axis=1)
    intraday_data["low"] = intraday_data[["low", "open", "close"]].min(axis=1)

    candle_data = intraday_data[["time", "open", "high", "low", "close"]]

    return candle_data.to_dict(orient="records")


LIVE_STATES = {"PREPRE", "PRE", "REGULAR", "POST", "POSTPOST"}
STATE_TTL_SECONDS = 60
QUIET_SECONDS = 300
CACHE_MAX_SIZE = 512
_state_cache: OrderedDict[str, tuple[float, str]] = OrderedDict()


def _cache_get[T](
    cache: OrderedDict[str, tuple[float, T]],
    key: str,
    ttl: float,
    now: float | None = None,
) -> T | None:
    cached = cache.get(key)
    if cached is None:
        return None
    if (time.monotonic() if now is None else now) - cached[0] >= ttl:
        cache.pop(key, None)
        return None
    cache.move_to_end(key)
    return cached[1]


def _cache_set[T](
    cache: OrderedDict[str, tuple[float, T]],
    key: str,
    value: T,
    now: float | None = None,
    max_size: int = CACHE_MAX_SIZE,
) -> None:
    cache[key] = (time.monotonic() if now is None else now, value)
    cache.move_to_end(key)
    while len(cache) > max_size:
        cache.popitem(last=False)


class MarketStateUnavailable(Exception):
    """could not determine market state"""


def market_state(symbol: str) -> str | None:
    cached = _cache_get(_state_cache, symbol, STATE_TTL_SECONDS)
    if cached is not None:
        return cached
    spend_yahoo_call()
    try:
        state = yf.Ticker(symbol).info.get("marketState") or "CLOSED"
    except Exception:
        return None
    _cache_set(_state_cache, symbol, state)
    return state


def is_live(symbol: str) -> bool:
    state = market_state(symbol)
    if state is None:
        raise MarketStateUnavailable("could not connect to yfinance")
    return state in LIVE_STATES


class Tick(TypedDict):
    time: float
    price: float


@asynccontextmanager
async def connect(symbol, on_message):
    spend_yahoo_call()

    def message_handler(trade_data):
        on_message(
            {
                "time": int(trade_data["time"]) / 1000,
                "price": float(trade_data["price"]),
            }
        )

    async with yf.AsyncWebSocket() as websocket:
        await websocket.subscribe(symbol)

        listen_task = asyncio.create_task(
            websocket.listen(message_handler=message_handler)
        )

        try:
            yield listen_task
        finally:
            if not listen_task.done():
                listen_task.cancel()
            try:
                await listen_task
            except asyncio.CancelledError:
                pass


async def stream_ticks(symbol: str) -> AsyncIterator[Tick]:
    queue: asyncio.Queue[Tick | None] = asyncio.Queue()

    async with connect(symbol, queue.put_nowait) as listener:
        listener.add_done_callback(lambda _: queue.put_nowait(None))
        while True:
            try:
                tick = await asyncio.wait_for(queue.get(), timeout=QUIET_SECONDS)
            except TimeoutError:
                if not await asyncio.to_thread(is_live, symbol):
                    return
                continue

            if tick is None:
                listener.result()
                return

            yield tick


class CurrencyUnavailable(Exception):
    """currency not found"""


def listing_currency(symbol):
    spend_yahoo_call()
    try:
        currency = yf.Ticker(symbol).history_metadata["currency"]
    except KeyError:
        raise CurrencyUnavailable("invalid symbol")
    except Exception:
        raise CurrencyUnavailable("could not connect to yfinance")
    if not currency:
        raise CurrencyUnavailable(f"couldn't find the currency for {symbol}")
    return currency.upper()


PRICE_TTL_SECONDS = 60
_price_cache: OrderedDict[str, tuple[float, Decimal]] = OrderedDict()


class PriceUnavailable(Exception):
    """no current price"""


def last_price(symbol: str) -> Decimal:
    cached = _cache_get(_price_cache, symbol, PRICE_TTL_SECONDS)
    if cached is not None:
        return cached
    if symbol in SEED_PRICES:
        return SEED_PRICES[symbol]
    spend_yahoo_call()
    try:
        price = yf.Ticker(symbol).history_metadata.get("regularMarketPrice")
    except Exception:
        raise PriceUnavailable("could not connect to yfinance")
    if price is None or not math.isfinite(price):
        raise PriceUnavailable(f"no price for {symbol}")
    value = Decimal(str(price))
    _cache_set(_price_cache, symbol, value)
    return value


def last_prices(symbols: Iterable[str]) -> dict[str, Decimal | PriceUnavailable]:
    now = time.monotonic()
    results: dict[str, Decimal | PriceUnavailable] = {}
    missing: list[str] = []

    for symbol in dict.fromkeys(symbols):
        cached = _cache_get(_price_cache, symbol, PRICE_TTL_SECONDS, now=now)
        if cached is not None:
            results[symbol] = cached
        elif symbol in SEED_PRICES:
            results[symbol] = SEED_PRICES[symbol]
        else:
            missing.append(symbol)

    if not missing:
        return results

    if len(missing) == 1:
        symbol = missing[0]
        try:
            results[symbol] = last_price(symbol)
        except PriceUnavailable as error:
            results[symbol] = error
        except YahooRateLimited as error:
            results[symbol] = PriceUnavailable(str(error))
        return results

    try:
        spend_yahoo_call()
    except YahooRateLimited as error:
        for symbol in missing:
            results[symbol] = PriceUnavailable(str(error))
        return results

    try:
        df = yf.download(
            missing,
            period="5d",
            progress=False,
            group_by="ticker",
            auto_adjust=False,
            threads=2,
        )
    except Exception:
        for symbol in missing:
            results[symbol] = PriceUnavailable("could not connect to yfinance")
        return results

    fetched_at = time.monotonic()
    available = (
        set(df.columns.get_level_values(0))
        if df is not None and not df.empty and isinstance(df.columns, pd.MultiIndex)
        else set()
    )
    for symbol in missing:
        price: float | None = None
        if symbol in available and "Close" in df[symbol]:
            closes = df[symbol]["Close"].dropna()
            if not closes.empty:
                price = float(closes.iloc[-1])
        if price is None or not math.isfinite(price):
            results[symbol] = PriceUnavailable(f"no price for {symbol}")
        else:
            value = Decimal(str(price))
            _cache_set(_price_cache, symbol, value, now=fetched_at)
            results[symbol] = value

    return results
