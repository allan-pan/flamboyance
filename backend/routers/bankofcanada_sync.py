import argparse
import json
import re
from datetime import date, datetime, timedelta
from decimal import Decimal
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from database import create_db_and_tables, engine
from routers.bankofcanada import FxRate
from sqlmodel import Session, col, select

GROUP = "FX_RATES_DAILY"

NEIGHBOUR_DAYS = 3
SERIES_PATTERN = re.compile(r"^FX([A-Z]{3})CAD$")


def _fetch_group(start: date, end: date) -> dict[str, dict[date, Decimal]]:
    url = f"https://www.bankofcanada.ca/valet/observations/group/{GROUP}/json?start_date={start.isoformat()}&end_date={end.isoformat()}"
    with urlopen(url, timeout=30) as response:
        payload = json.load(response)

    rates: dict[str, dict[date, Decimal]] = {}
    for observation in payload.get("observations", []):
        day = date.fromisoformat(observation["d"])
        for series, value in observation.items():
            match = SERIES_PATTERN.match(series)
            if match and isinstance(value, dict) and value.get("v") is not None:
                rates.setdefault(match.group(1), {})[day] = Decimal(value["v"])
    return rates


def new_rows(
    published: dict[date, Decimal],
    start: date,
    end: date,
    today: date,
    stored: set[date],
) -> dict[date, Decimal]:
    rows = {}
    day = start
    while day <= end:
        if day not in stored:
            if day in published:
                rows[day] = published[day]
            elif day < today or (day == today and day.weekday() >= 5):
                nearest = min(
                    published, key=lambda p: (abs((p - day).days), p), default=None
                )
                if nearest is not None:
                    rows[day] = published[nearest]
        day += timedelta(days=1)
    return rows


def sync(session: Session, start: date, end: date, today: date) -> int:
    published_by_currency = _fetch_group(
        start - timedelta(days=NEIGHBOUR_DAYS), end + timedelta(days=NEIGHBOUR_DAYS)
    )
    existing = session.exec(
        select(FxRate).where(
            col(FxRate.rate_date) >= start, col(FxRate.rate_date) <= end
        )
    ).all()
    stored = {(row.currency, row.rate_date) for row in existing}

    added = 0
    for currency, published in published_by_currency.items():
        stored_days = {day for code, day in stored if code == currency}
        for day, rate in new_rows(published, start, end, today, stored_days).items():
            session.add(FxRate(currency=currency, rate_date=day, rate_to_cad=rate))
            added += 1
    session.commit()
    return added


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=date.fromisoformat)
    parser.add_argument("--end", type=date.fromisoformat)
    args = parser.parse_args()

    today = datetime.now(ZoneInfo("America/Toronto")).date()
    end = args.end or today
    start = args.start or end - timedelta(days=6)

    create_db_and_tables()
    with Session(engine) as session:
        added = sync(session, start, end, today)
    print(f"{start} to {end}: added {added} rows")


if __name__ == "__main__":
    main()
