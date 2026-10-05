import os

DB_USER = os.environ.get("DB_USER", "marketuser")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "marketpass")
DB_NAME = os.environ.get("DB_NAME", "marketdata")
DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_PORT = os.environ.get("DB_PORT", "5433")

CONN_STRING = f'dbname={DB_NAME} user={DB_USER} password={DB_PASSWORD} host={DB_HOST} port={DB_PORT}'

DATA_SOURCE = os.environ.get("DATA_SOURCE", "finnhub") # finnhub / yfinance

FINNHUB_API_KEY = os.environ.get("FINNHUB_API_KEY")

if not FINNHUB_API_KEY:
    raise RuntimeError("FINNHUB_API_KEY is not set")

FINNHUB_SECRET = os.environ.get("FINNHUB_SECRET", "")
FINNHUB_URL = f"wss://ws.finnhub.io?token={FINNHUB_API_KEY}"

QUEUE_SIZE = 1000
BACKOFF_START = 1
BACKOFF_CAP = 60
BATCH_MIN_SIZE = 10
BATCH_MAX_TIME = 10
