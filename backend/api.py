import asyncio
import time
from collections.abc import AsyncIterable
from typing import TypedDict

from auth import router as auth_router
from fastapi import APIRouter
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel
from routers import yfinance_api
from trades import router as trade_router

router = APIRouter()
router.include_router(auth_router)
router.include_router(trade_router)


@router.get("/quote/{symbol:path}")
async def quote(symbol: str):
    return yfinance_api.fetch_historical_data(symbol)


@router.get("/quoteid/{symbol:path}")
async def quoteid(symbol: str):
    return yfinance_api.fetch_intraday_data(symbol)


class Price(BaseModel):
    time: str
    price: float


CLOSED = ServerSentEvent(event="closed", data="market closed")


async def market_is_live(symbol: str) -> bool:
    return await asyncio.to_thread(yfinance_api.is_live, symbol)


@router.get("/price/{symbol:path}", response_class=EventSourceResponse)
async def price(symbol: str) -> AsyncIterable[ServerSentEvent]:
    if not await market_is_live(symbol):
        yield CLOSED
        return
    async for item in yfinance_api.fetch_price(symbol):
        yield ServerSentEvent(data=Price(**item))
    yield CLOSED


class OHLCCandle(TypedDict):
    time: int
    open: float
    high: float
    low: float
    close: float


@router.get("/idcandles/{symbol:path}", response_class=EventSourceResponse)
async def idcandles(symbol: str) -> AsyncIterable[ServerSentEvent]:
    if not await market_is_live(symbol):
        yield CLOSED
        return

    current_minute_key = (int(time.time()) // 60 + 1) * 60
    current_candle: OHLCCandle | None = None

    async for message in yfinance_api.fetch_idcandle(symbol):
        minute_key = (int(message["time"]) // 60) * 60
        price = message["price"]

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

    yield CLOSED
