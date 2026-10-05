import asyncio

import psycopg2
import psycopg2.extras
from config import CONN_STRING
from fastapi import APIRouter, HTTPException
from fastapi.sse import EventSourceResponse
from routers import yfinance_api

router = APIRouter()

@router.get("/trades")
def trades(limit:int = 50):
    query_limit = limit if 100 > limit > 0 else 50
    try:
        with psycopg2.connect(CONN_STRING) as conn, conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            query = "SELECT * FROM trades ORDER BY timestamp DESC LIMIT %s"
            cur.execute(query, (query_limit,))

            return cur.fetchall()

    except psycopg2.DatabaseError as e:
        raise HTTPException(
            status_code=500, detail=str(e)
        )

@router.get("/id_candles/{symbol:path}")
async def id_candles(symbol: str):
    return "bleh"

@router.get("/quote/{symbol:path}")
async def quote(symbol: str):
    return yfinance_api.fetch_historical_data(symbol)

class Price:
    time: str
    price: float

@router.get("/price/{symbol:path}", response_class=EventSourceResponse)
async def price(symbol: str):
    async for item in yfinance_api.fetch_price(symbol):
        yield item
