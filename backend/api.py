import asyncio
import time
from collections.abc import AsyncIterable
from datetime import datetime
from typing import TypedDict
from zoneinfo import ZoneInfo

from auth import router as auth_router
from fastapi import APIRouter, HTTPException
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel
from routers import yfinance_api
from trades import router as trade_router

router = APIRouter()
router.include_router(auth_router)
router.include_router(trade_router)

UNAVAILABLE_MESSAGE = "could not connect to yfinance"
TORONTO_TZ = ZoneInfo("America/Toronto")


@router.get("/quote/{symbol:path}")
def quote(symbol: str):
    try:
        return yfinance_api.fetch_historical_data(symbol)
    except yfinance_api.InvalidSymbol:
        raise HTTPException(status_code=404, detail="invalid symbol")
    except Exception:
        raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE)


@router.get("/quoteid/{symbol:path}")
def quoteid(symbol: str):
    try:
        return yfinance_api.fetch_intraday_data(symbol)
    except Exception:
        raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE)


class Price(BaseModel):
    time: str
    price: float


CLOSED = ServerSentEvent(event="closed", raw_data="market closed")
UNAVAILABLE = ServerSentEvent(event="closed", raw_data=UNAVAILABLE_MESSAGE)


async def closed_event(symbol: str) -> ServerSentEvent | None:
    state = await asyncio.to_thread(yfinance_api.market_state, symbol)
    if state is None:
        return UNAVAILABLE
    if state not in yfinance_api.LIVE_STATES:
        return CLOSED
    return None


@router.get("/price/{symbol:path}", response_class=EventSourceResponse)
async def price(symbol: str) -> AsyncIterable[ServerSentEvent]:
    closed = await closed_event(symbol)
    if closed is not None:
        yield closed
        return
    try:
        async for tick in yfinance_api.stream_ticks(symbol):
            formatted_time = datetime.fromtimestamp(
                tick["time"], TORONTO_TZ
            ).strftime("%B %d at %H:%M:%S")
            yield ServerSentEvent(
                data=Price(time=formatted_time, price=tick["price"])
            )
    except Exception:
        yield UNAVAILABLE
        return
    yield CLOSED


class OHLCCandle(TypedDict):
    time: int
    open: float
    high: float
    low: float
    close: float


@router.get("/idcandles/{symbol:path}", response_class=EventSourceResponse)
async def idcandles(symbol: str) -> AsyncIterable[ServerSentEvent]:
    closed = await closed_event(symbol)
    if closed is not None:
        yield closed
        return

    current_minute_key = (int(time.time()) // 60 + 1) * 60
    current_candle: OHLCCandle | None = None

    try:
        async for tick in yfinance_api.stream_ticks(symbol):
            minute_key = (int(tick["time"]) // 60) * 60
            price = tick["price"]

            if minute_key < current_minute_key:
                continue

            elif minute_key == current_minute_key:
                if not current_candle:
                    current_candle = {
                        "time": minute_key,
                        "open": price,
                        "high": price,
                        "low": price,
                        "close": price,
                    }
                else:
                    current_candle["high"] = max(price, current_candle["high"])
                    current_candle["low"] = min(price, current_candle["low"])
                    current_candle["close"] = price
            else:
                if current_candle:
                    yield ServerSentEvent(data=current_candle)
                current_minute_key = minute_key
                current_candle = {
                    "time": minute_key,
                    "open": price,
                    "high": price,
                    "low": price,
                    "close": price,
                }
    except Exception:
        yield UNAVAILABLE
        return

    yield CLOSED
