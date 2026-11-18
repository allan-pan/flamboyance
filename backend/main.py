import asyncio
import os
from contextlib import asynccontextmanager

from api import router
from database import create_db_and_tables
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from routers.yfinance_api import YahooRateLimited


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(create_db_and_tables)
    yield


def yahoo_rate_limited(request, error: YahooRateLimited) -> JSONResponse:
    return JSONResponse(
        {"detail": "too many requests"},
        status_code=429,
        headers={"Retry-After": str(error.retry_after)},
    )


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)
app.add_exception_handler(YahooRateLimited, yahoo_rate_limited)
app.include_router(router)
cors_origins = [
    origin
    for origin in (
        configured_origin.strip()
        for configured_origin in os.getenv("CORS_ORIGINS", "").split(",")
    )
    if origin and origin != "*"
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
