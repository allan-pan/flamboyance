from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import Numeric
from sqlmodel import Field, Session, SQLModel, col, select


class RateUnavailable(Exception):
    """no rate for this date and currency"""


class FxRate(SQLModel, table=True):
    __tablename__ = "fx_rates"  # type: ignore[assignment]
    currency: str = Field(primary_key=True, max_length=3)
    rate_date: date = Field(primary_key=True)
    rate_to_cad: Decimal = Field(sa_type=Numeric(18, 8))


def cad_rate(session: Session, currency: str, on: date) -> Decimal:
    if currency == "CAD":
        return Decimal(1)
    if not currency.isalpha():
        raise RateUnavailable(f"{currency!r} not currency code")

    row = session.get(FxRate, (currency, on))
    if row is not None:
        return row.rate_to_cad

    message = f"no {currency} rate loaded for {on}"
    today = datetime.now(ZoneInfo("America/Toronto")).date() 
    if on == today and on.weekday() < 5:
        message += "; rate is loaded 16:30 ET"
    raise RateUnavailable(message)

def latest_cad_rate(session: Session, currency: str, on: date) -> Decimal:
    if currency == "CAD":
        return Decimal(1)
    row = session.exec(
        select(FxRate)
        .where(col(FxRate.currency) == currency, col(FxRate.rate_date) <= on)
        .order_by(col(FxRate.rate_date).desc())
    ).first()
    if row is None:
        raise RateUnavailable(f"no {currency} rate {on}")
    return row.rate_to_cad