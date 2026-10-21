import logging
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from database import create_db_and_tables, engine
from routers.bankofcanada_sync import sync
from sqlmodel import Session

RUN_HOUR, RUN_MINUTE = 18, 0
LOOKBACK_DAYS = 7

log = logging.getLogger("fx_scheduler")


def next_run(now: datetime) -> datetime:
    run = now.replace(hour=RUN_HOUR, minute=RUN_MINUTE, second=0, microsecond=0)
    return run if run > now else run + timedelta(days=1)


def run_once() -> None:
    today = datetime.now(ZoneInfo("America/Toronto")).date()
    start = today - timedelta(days=LOOKBACK_DAYS - 1)
    with Session(engine) as session:
        added = sync(session, start, today, today)
    log.info("synced %s to %s: added %d rows", start, today, added)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s"
    )
    create_db_and_tables()

    try:
        run_once()
    except Exception:
        log.exception("startup sync failed")

    while True:
        now = datetime.now(ZoneInfo("America/Toronto"))
        run_at = next_run(now)
        log.info("next sync at %s", run_at.isoformat())
        time.sleep((run_at - now).total_seconds())
        try:
            run_once()
        except Exception:
            log.exception("sync failed")


if __name__ == "__main__":
    main()
