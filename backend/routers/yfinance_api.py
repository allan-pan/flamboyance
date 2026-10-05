import asyncio
from contextlib import asynccontextmanager
from datetime import datetime

import yfinance as yf
from config import *
from helpers import shutdown_ws


def fetch_historical_data(symbol):
    ticker = yf.Ticker(symbol)

    historical_data = ticker.history(period='max', interval="1d")
    current_price = {"price": ticker.fast_info.last_price, "time": datetime.now().strftime("%B %d at %H:%M:%S")}
    
    
    return [parse_historical_data(historical_data), current_price]
    
def parse_historical_data(historical_data):
    historical_data = historical_data.reset_index()
    if "Date" in historical_data.columns:
        historical_data["time"] = historical_data["Date"].dt.strftime("%Y-%m-%d")

    historical_data.columns = historical_data.columns.str.lower()
    historical_data.rename(columns={'volume': 'value'}, inplace=True)

    volume_data = historical_data[["time", "value"]]
    candle_data = historical_data[["time", "open", "high", "low", "close"]]

    return[candle_data.to_dict(orient="records"), volume_data.to_dict(orient="records")]

@asynccontextmanager
async def connect(symbol, on_message, shutdown_event):
    def message_handler(trade_data):
        message = {"time": int(trade_data["time"]) / 1000, "price": float(trade_data["price"])} # "symbol": trade_data["id"],
        if trade_data:
            on_message(message)

    async with yf.AsyncWebSocket() as websocket:
        await websocket.subscribe(symbol)

        listen_task = asyncio.create_task(websocket.listen(message_handler=message_handler))

        try:
            yield listen_task
        finally:
            listen_task.cancel()
 
async def fetch_price(symbol):
    last_price = None
    current_price = None

    def on_message(message):
        nonlocal current_price 
        current_price = {k: (datetime.fromtimestamp(message[k]).strftime("%B %d at %H:%M:%S") if k == "time" else message[k]) for k in ["time", "price"] if k in message} 

    async with connect(symbol, on_message, shutdown_ws) as listener:            
        while True:
            if current_price is not None and current_price != last_price:
                last_price = current_price
                yield current_price
            if listener.done():
                listener.result()
                return
           
            await asyncio.sleep(1) # config