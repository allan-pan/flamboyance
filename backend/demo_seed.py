import os
import sys
from decimal import Decimal
from uuid import UUID

from auth.models import User
from database import engine
from demo_seed_data import SEED_TRADES
from routers.bankofcanada import RateUnavailable, cad_rate
from sqlmodel import Session, select
from trades import Trade

DEMO_USER_ID = UUID(os.environ["DEMO_USER_ID"])
DEMO_EMAIL = os.environ.get("DEMO_EMAIL", "demo@example.com")


def main() -> None:
    with Session(engine) as session:
        if session.exec(select(Trade).where(Trade.user_id == DEMO_USER_ID)).first():
            sys.exit("demo user already has trades, nothing inserted")

        if session.get(User, DEMO_USER_ID) is None:
            session.add(
                User(id=DEMO_USER_ID, email=DEMO_EMAIL, hashed_password="unused")
            )

        for symbol, currency, trade, quantity, price, commission, trade_date in SEED_TRADES:
            try:
                fx_rate = cad_rate(session, currency, trade_date)
            except RateUnavailable as error:
                session.rollback()
                sys.exit(f"{error}. backfill rates first")
            session.add(
                Trade(
                    user_id=DEMO_USER_ID,
                    symbol=symbol,
                    trade=trade,
                    quantity=Decimal(quantity),
                    price=Decimal(price),
                    commission=Decimal(commission),
                    currency=currency,
                    fx_rate_to_cad=fx_rate,
                    trade_date=trade_date,
                )
            )

        session.commit()
    print(f"inserted {len(SEED_TRADES)} trades for {DEMO_EMAIL}")


if __name__ == "__main__":
    main()
