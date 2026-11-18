import asyncio
import math
import os
import threading
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime
from decimal import Decimal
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


def fetch_historical_data(symbol):
    spend_yahoo_call()
    ticker = yf.Ticker(symbol)

    historical_data = ticker.history(period="max", interval="1d")
    if historical_data.empty:
        raise InvalidSymbol(symbol)
    historical_data = historical_data.dropna(subset=["Open", "High", "Low", "Close"])

    last_price = ticker.fast_info.last_price
    if last_price is not None and math.isnan(last_price):
        last_price = None
    current_price = {
        "price": last_price,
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
        "price": ticker.fast_info.last_price,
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
_state_cache: dict[str, tuple[float, str]] = {}


def market_state(symbol: str) -> str | None:
    cached = _state_cache.get(symbol)
    if cached is not None and time.monotonic() - cached[0] < STATE_TTL_SECONDS:
        return cached[1]
    spend_yahoo_call()
    try:
        state = yf.Ticker(symbol).info.get("marketState") or "CLOSED"
    except Exception:
        return None
    _state_cache[symbol] = (time.monotonic(), state)
    return state


def is_live(symbol: str) -> bool:
    state = market_state(symbol)
    return state is None or state in LIVE_STATES


@asynccontextmanager
async def connect(symbol, on_message):
    spend_yahoo_call()

    def message_handler(trade_data):
        message = {
            "time": int(trade_data["time"]) / 1000,
            "price": float(trade_data["price"]),
        }
        if trade_data:
            on_message(message)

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


async def fetch_price(symbol):
    last_price = None
    current_price = None

    def on_message(message):
        nonlocal current_price
        current_price = {
            k: (
                datetime.fromtimestamp(message[k], ZoneInfo("America/Toronto")).strftime("%B %d at %H:%M:%S")
                if k == "time"
                else message[k]
            )
            for k in ["time", "price"]
            if k in message
        }

    async with connect(symbol, on_message) as listener:
        last_activity = time.monotonic()
        while True:
            if current_price is not None and current_price != last_price:
                last_price = current_price
                last_activity = time.monotonic()
                yield current_price
            if listener.done():
                listener.result()
                return
            if time.monotonic() - last_activity >= QUIET_SECONDS:
                last_activity = time.monotonic()
                if not await asyncio.to_thread(is_live, symbol):
                    return

            await asyncio.sleep(1)


async def fetch_idcandle(symbol):
    last_price = None
    current_price = None

    def on_message(message):
        nonlocal current_price
        current_price = {
            k: (int(message[k]) if k == "time" else message[k])
            for k in ["time", "price"]
            if k in message
        }

    async with connect(symbol, on_message) as listener:
        last_activity = time.monotonic()
        while True:
            if current_price is not None and current_price != last_price:
                last_price = current_price
                last_activity = time.monotonic()
                yield current_price
            if listener.done():
                listener.result()
                return
            if time.monotonic() - last_activity >= QUIET_SECONDS:
                last_activity = time.monotonic()
                if not await asyncio.to_thread(is_live, symbol):
                    return

            await asyncio.sleep(1)


class CurrencyUnavailable(Exception):
    """currency not found"""


def listing_currency(symbol):
    spend_yahoo_call()
    try:
        currency = yf.Ticker(symbol).fast_info.currency
    except KeyError:
        raise CurrencyUnavailable("invalid symbol")
    except Exception:
        raise CurrencyUnavailable("could not connect to yfinance")
    if not currency:
        raise CurrencyUnavailable(f"couldn't find the currency for {symbol}")
    return currency.upper()


PRICE_TTL_SECONDS = 60
_price_cache: dict[str, tuple[float, Decimal]] = {}


class PriceUnavailable(Exception):
    """no current price"""


def last_price(symbol: str) -> Decimal:
    cached = _price_cache.get(symbol)
    if cached is not None and time.monotonic() - cached[0] < PRICE_TTL_SECONDS:
        return cached[1]
    if symbol in SEED_PRICES:
        return SEED_PRICES[symbol]
    spend_yahoo_call()
    try:
        price = yf.Ticker(symbol).fast_info.last_price
    except Exception:
        raise PriceUnavailable("could not connect to yfinance")
    if price is None or not math.isfinite(price):
        raise PriceUnavailable(f"no price for {symbol}")
    value = Decimal(str(price))
    _price_cache[symbol] = (time.monotonic(), value)
    return value
