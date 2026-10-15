from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Literal
from uuid import UUID

from auth.models import User
from auth.security import CurrentUser
from database import SessionDep
from fastapi import APIRouter, HTTPException, status
from pydantic import field_validator
from sqlalchemy import CheckConstraint, DateTime, Numeric, text
from sqlmodel import Field, Session, SQLModel, col, select


def _utcnow():
    return datetime.now(UTC)


class Trade(SQLModel, table=True):
    __tablename__ = "trades"  # type: ignore[assignment]
    __table_args__ = (
        CheckConstraint("trade IN ('buy', 'sell')", name="trade_valid"),
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("price > 0", name="price_positive"),
    )

    id: UUID | None = Field(
        default=None,
        primary_key=True,
        sa_column_kwargs={"server_default": text("uuidv7()")},
    )
    user_id: UUID = Field(foreign_key="users.id", index=True)
    symbol: str = Field(max_length=12, index=True)
    trade: str = Field(max_length=4)
    quantity: Decimal = Field(sa_type=Numeric(18, 6))
    price: Decimal = Field(sa_type=Numeric(18, 4))
    trade_date: date = Field(index=True)
    created_at: datetime = Field(default_factory=_utcnow, sa_type=DateTime(timezone=True))


class TradeCreate(SQLModel):
    symbol: str = Field(min_length=1, max_length=12)
    trade: Literal["buy", "sell"]
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    price: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    trade_date: date

    @field_validator("trade_date")
    @classmethod
    def trade_date_must_not_be_future(cls, trade_date):
        if trade_date > datetime.now(UTC).date() + timedelta(days=1):
            raise ValueError("trade in the future")
        return trade_date


class TradePublic(SQLModel):
    id: UUID
    symbol: str
    trade: str
    quantity: Decimal
    price: Decimal
    trade_date: date
    created_at: datetime



def _without_scientific_notation(amount):
    return format(amount.normalize(), "f")


class InsufficientShares(Exception):
    """not enough shares"""


def _ordering_key(trade_date, trade):
    return (trade_date, 0 if trade == "buy" else 1)


def create_trade(session: Session, user_id: UUID, new_trade: TradeCreate):
    symbol = new_trade.symbol.strip().upper()
    recorded_at = _utcnow()

    session.exec(select(User).where(col(User.id) == user_id).with_for_update()).one()

    if new_trade.trade == "sell":
        existing_rows = session.exec(
            select(col(Trade.trade_date), col(Trade.trade), col(Trade.quantity)).where(
                col(Trade.user_id) == user_id,
                col(Trade.symbol) == symbol,
            )
        ).all()

        timeline = [(row_date, row_trade, row_quantity, False) for row_date, row_trade, row_quantity in existing_rows]
        timeline.append((new_trade.trade_date, new_trade.trade, new_trade.quantity, True))
        timeline.sort(key=lambda row: _ordering_key(row[0], row[1]))
 
        running_share_count = Decimal(0)
        for row_date, row_trade, row_quantity, is_new_trade in timeline:
            running_share_count += row_quantity if row_trade == "buy" else -row_quantity
 
            if running_share_count < 0:
                if is_new_trade:
                    shares_before_this_sell = running_share_count + new_trade.quantity
                    raise InsufficientShares(
                        f"you only have {_without_scientific_notation(shares_before_this_sell)} "
                        f"shares of {symbol} as of {row_date:%Y-%m-%d} to sell"
                    )
                raise InsufficientShares(
                    f"Adding this sell would leave you short {symbol} on "
                    f"{row_date:%Y-%m-%d}, which a later sell depends on"
                )

    saved_trade = Trade(
        user_id=user_id,
        symbol=symbol,
        trade=new_trade.trade,
        quantity=new_trade.quantity,
        price=new_trade.price,
        trade_date=new_trade.trade_date,
        created_at=recorded_at,
    )
    session.add(saved_trade)
    session.commit()
    session.refresh(saved_trade)
    return saved_trade


def list_trades(session: Session, user_id: UUID):
    return list(
        session.exec(
            select(Trade)
            .where(col(Trade.user_id) == user_id)
            .order_by(col(Trade.trade_date).desc(), col(Trade.created_at).desc())
        ).all()
    )



router = APIRouter(prefix="/trades")


@router.post("", response_model=TradePublic, status_code=status.HTTP_201_CREATED)
def add_trade(new_trade: TradeCreate, session: SessionDep, current_user: CurrentUser):
    try:
        return create_trade(session, current_user.id, new_trade)
    except InsufficientShares as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(error))


@router.get("", response_model=list[TradePublic])
def get_trades(session: SessionDep, current_user: CurrentUser):
    return list_trades(session, current_user.id)