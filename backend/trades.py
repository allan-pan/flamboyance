from dataclasses import asdict
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from acb import Oversold, SplitInput, TradeInput, compute_acb, sales_in_year
from auth.models import User
from auth.security import CurrentUser
from database import SessionDep
from fastapi import APIRouter, HTTPException, status
from pydantic import field_validator, model_validator
from routers.bankofcanada import RateUnavailable, cad_rate, latest_cad_rates
from routers.yfinance_api import (
    CurrencyUnavailable,
    PriceUnavailable,
    last_prices,
    listing_currency,
)
from sqlalchemy import CheckConstraint, DateTime, Numeric, UniqueConstraint, func, text
from sqlmodel import Field, Session, SQLModel, col, select


def _utcnow():
    return datetime.now(UTC)


class Trade(SQLModel, table=True):
    __tablename__ = "trades"  # type: ignore[assignment]
    __table_args__ = (
        CheckConstraint("trade IN ('buy', 'sell')", name="trade_valid"),
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("price > 0", name="price_positive"),
        CheckConstraint("commission >= 0", name="commission_not_negative"),
        CheckConstraint("fx_rate_to_cad > 0", name="fx_rate_positive"),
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
    commission: Decimal = Field(sa_type=Numeric(18, 4))
    currency: str = Field(max_length=3)
    fx_rate_to_cad: Decimal = Field(sa_type=Numeric(18, 8))
    trade_date: date = Field(index=True)
    created_at: datetime = Field(
        default_factory=_utcnow, sa_type=DateTime(timezone=True)
    )


class Split(SQLModel, table=True):
    __tablename__ = "splits"  # type: ignore[assignment]
    __table_args__ = (
        CheckConstraint("numerator > 0", name="split_numerator_positive"),
        CheckConstraint("denominator > 0", name="split_denominator_positive"),
        CheckConstraint("numerator <> denominator", name="split_ratio_not_one"),
        UniqueConstraint("user_id", "symbol", "ex_date", name="split_unique_per_day"),
    )

    id: UUID | None = Field(
        default=None,
        primary_key=True,
        sa_column_kwargs={"server_default": text("uuidv7()")},
    )
    user_id: UUID = Field(foreign_key="users.id", index=True)
    symbol: str = Field(max_length=12, index=True)
    numerator: int  
    denominator: int  
    ex_date: date = Field(index=True)
    created_at: datetime = Field(
        default_factory=_utcnow, sa_type=DateTime(timezone=True)
    )


class TradeCreate(SQLModel):
    symbol: str = Field(min_length=1, max_length=12)
    trade: Literal["buy", "sell"]
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    price: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    commission: Decimal = Field(ge=0, max_digits=18, decimal_places=4)
    trade_date: date

    @field_validator("trade_date")
    @classmethod
    def trade_date_must_not_be_future(cls, trade_date):
        if trade_date > datetime.now(UTC).date() + timedelta(days=1):
            raise ValueError("trade in the future")
        return trade_date


class SplitCreate(SQLModel):
    symbol: str = Field(min_length=1, max_length=12)
    numerator: int = Field(gt=0, le=10000)
    denominator: int = Field(gt=0, le=10000)
    ex_date: date

    @field_validator("ex_date")
    @classmethod
    def ex_date_must_not_be_future(cls, ex_date):
        if ex_date > datetime.now(UTC).date() + timedelta(days=1):
            raise ValueError("split in the future")
        return ex_date

    @model_validator(mode="after")
    def ratio_must_not_be_one(self):
        if self.numerator == self.denominator:
            raise ValueError("ratio must not be 1:1")
        return self


class SplitPublic(SQLModel):
    id: UUID
    symbol: str
    numerator: int
    denominator: int
    ex_date: date
    created_at: datetime


class TradePublic(SQLModel):
    id: UUID
    symbol: str
    trade: str
    quantity: Decimal
    price: Decimal
    commission: Decimal
    currency: str
    fx_rate_to_cad: Decimal
    trade_date: date
    created_at: datetime


class AcbStepResponse(SQLModel):
    trade_date: date
    trade: str
    quantity: Decimal
    price: Decimal
    commission: Decimal
    currency: str | None
    shares_held_after: Decimal
    total_cost_after: Decimal
    cost_per_share_after: Decimal | None
    realized_gain: Decimal | None
    ratio: str | None


class InsufficientShares(Exception):
    """not enough shares"""


class UnknownUser(Exception):
    """user row not found"""


def _lock_user(session: Session, user_id: UUID) -> bool:
    row = session.exec(
        select(User).where(col(User.id) == user_id).with_for_update()
    ).first()
    return row is not None


def _user_trades(session: Session, user_id, symbol: str | None = None):
    statement = select(Trade).where(col(Trade.user_id) == user_id)
    if symbol is not None:
        statement = statement.where(col(Trade.symbol) == symbol)
    return list(session.exec(statement).all())


def _as_input(trade):
    return TradeInput(
        trade_date=trade.trade_date,
        trade=trade.trade,
        quantity=trade.quantity,
        price=trade.price * trade.fx_rate_to_cad,
        commission=trade.commission * trade.fx_rate_to_cad,
        created_at=trade.created_at,
    )


def _user_splits(session: Session, user_id, symbol: str | None = None) -> list[Split]:
    statement = select(Split).where(col(Split.user_id) == user_id)
    if symbol is not None:
        statement = statement.where(col(Split.symbol) == symbol)
    return list(session.exec(statement).all())


def _as_split_input(split: Split) -> SplitInput:
    return SplitInput(
        ex_date=split.ex_date,
        numerator=split.numerator,
        denominator=split.denominator,
        created_at=split.created_at,
    )


def _splits_by_symbol(splits: list[Split]) -> dict[str, list[SplitInput]]:
    grouped: dict[str, list[SplitInput]] = {}
    for split in splits:
        grouped.setdefault(split.symbol, []).append(_as_split_input(split))
    return grouped


def _text_or_none(amount) -> str | None:
    return None if amount is None else str(amount)


def _sale_row(step, symbol: str) -> dict:
    return {
        "trade_date": step.trade_date.isoformat(),
        "symbol": symbol,
        "currency": "CAD",
        "quantity": _text_or_none(step.quantity),
        "proceeds": _text_or_none(step.quantity * step.price),
        "acb": _text_or_none(step.cost_of_shares_sold),
        "commission": _text_or_none(step.commission),
        "gain": _text_or_none(step.realized_gain),
    }


def create_trade(session: Session, user_id: UUID, new_trade: TradeCreate):
    symbol = new_trade.symbol.strip().upper()
    recorded_at = _utcnow()

    currency = listing_currency(symbol)
    fx_rate = cad_rate(session, currency, new_trade.trade_date)

    if not _lock_user(session, user_id):
        raise UnknownUser("not authenticated")

    new_input = TradeInput(
        trade_date=new_trade.trade_date,
        trade=new_trade.trade,
        quantity=new_trade.quantity,
        price=new_trade.price * fx_rate,
        commission=new_trade.commission * fx_rate,
        created_at=recorded_at,
    )
    if new_trade.trade == "sell":
        history = [_as_input(t) for t in _user_trades(session, user_id, symbol)]
        splits = [_as_split_input(s) for s in _user_splits(session, user_id, symbol)]
        try:
            compute_acb(history + [new_input], splits)
        except Oversold:
            raise InsufficientShares("not enough shares")

    saved_trade = Trade(
        user_id=user_id,
        symbol=symbol,
        trade=new_trade.trade,
        quantity=new_trade.quantity,
        price=new_trade.price,
        commission=new_trade.commission,
        currency=currency,
        fx_rate_to_cad=fx_rate,
        trade_date=new_trade.trade_date,
        created_at=recorded_at,
    )
    session.add(saved_trade)
    session.commit()
    session.refresh(saved_trade)
    return saved_trade


router = APIRouter(prefix="/trades")


@router.get("", response_model=list[TradePublic])
def get_trades(session: SessionDep, current_user: CurrentUser):
    return list(
        session.exec(
            select(Trade)
            .where(col(Trade.user_id) == current_user.id)
            .order_by(col(Trade.trade_date).desc(), col(Trade.created_at).desc())
        ).all()
    )


@router.post("", response_model=TradePublic, status_code=status.HTTP_201_CREATED)
def add_trade(new_trade: TradeCreate, session: SessionDep, current_user: CurrentUser):
    try:
        return create_trade(session, current_user.id, new_trade)
    except UnknownUser:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")
    except (InsufficientShares, RateUnavailable, CurrencyUnavailable) as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(error))


@router.get("/splits", response_model=list[SplitPublic])
def get_splits(session: SessionDep, current_user: CurrentUser):
    return list(
        session.exec(
            select(Split)
            .where(col(Split.user_id) == current_user.id)
            .order_by(col(Split.ex_date).desc(), col(Split.created_at).desc())
        ).all()
    )


@router.post("/splits", response_model=SplitPublic, status_code=status.HTTP_201_CREATED)
def add_split(new_split: SplitCreate, session: SessionDep, current_user: CurrentUser):
    symbol = new_split.symbol.strip().upper()
    recorded_at = _utcnow()

    if not _lock_user(session, current_user.id):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")

    existing = session.exec(
        select(Split).where(
            col(Split.user_id) == current_user.id,
            col(Split.symbol) == symbol,
            col(Split.ex_date) == new_split.ex_date,
        )
    ).first()
    if existing is not None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "split already recorded for that date"
        )

    new_input = SplitInput(
        ex_date=new_split.ex_date,
        numerator=new_split.numerator,
        denominator=new_split.denominator,
        created_at=recorded_at,
    )
    trades = [_as_input(t) for t in _user_trades(session, current_user.id, symbol)]
    splits = [
        _as_split_input(s) for s in _user_splits(session, current_user.id, symbol)
    ]
    try:
        steps = compute_acb(trades, splits + [new_input])
    except Oversold:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "later sell depends on this split"
        )
    if not any(
        step.trade == "split" and step.trade_date == new_split.ex_date for step in steps
    ):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "no shares held on that date"
        )

    saved_split = Split(
        user_id=current_user.id,
        symbol=symbol,
        numerator=new_split.numerator,
        denominator=new_split.denominator,
        ex_date=new_split.ex_date,
        created_at=recorded_at,
    )
    session.add(saved_split)
    session.commit()
    session.refresh(saved_split)
    return saved_split


@router.delete("/splits/{split_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_split(split_id: UUID, session: SessionDep, current_user: CurrentUser):
    if not _lock_user(session, current_user.id):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")

    split = session.exec(
        select(Split).where(
            col(Split.id) == split_id, col(Split.user_id) == current_user.id
        )
    ).first()
    if split is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "split not found")

    trades = [
        _as_input(t) for t in _user_trades(session, current_user.id, split.symbol)
    ]
    remaining = [
        _as_split_input(s)
        for s in _user_splits(session, current_user.id, split.symbol)
        if s.id != split.id
    ]
    try:
        compute_acb(trades, remaining)
    except Oversold:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "later sell depends on this split"
        )

    session.delete(split)
    session.commit()


@router.delete("/{trade_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trade(trade_id: UUID, session: SessionDep, current_user: CurrentUser):
    if not _lock_user(session, current_user.id):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")

    trade = session.exec(
        select(Trade).where(
            col(Trade.id) == trade_id, col(Trade.user_id) == current_user.id
        )
    ).first()
    if trade is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "trade not found")

    others = [
        _as_input(t)
        for t in _user_trades(session, current_user.id, trade.symbol)
        if t.id != trade.id
    ]
    splits = [
        _as_split_input(s) for s in _user_splits(session, current_user.id, trade.symbol)
    ]
    try:
        compute_acb(others, splits)
    except Oversold:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "later sell depends on this trade"
        )

    session.delete(trade)
    session.commit()


@router.get("/acb/years")
def acb_years(session: SessionDep, current_user: CurrentUser):
    year = datetime.now(UTC).year
    first_trade = session.exec(
        select(func.min(col(Trade.trade_date))).where(
            col(Trade.user_id) == current_user.id
        )
    ).one()
    if first_trade is None:
        return [year]
    first_year = first_trade.year
    return list(range(first_year, max(year, first_year) + 1))


@router.get("/acb/summary")
def acb_summary(year: int, session: SessionDep, current_user: CurrentUser):
    sold_symbols = session.exec(
        select(col(Trade.symbol))
        .where(
            col(Trade.user_id) == current_user.id,
            col(Trade.trade) == "sell",
            col(Trade.trade_date) >= date(year, 1, 1),
            col(Trade.trade_date) <= date(year, 12, 31),
        )
        .distinct()
    ).all()

    by_symbol: dict[str, list[Trade]] = {}
    for trade in _user_trades(session, current_user.id):
        by_symbol.setdefault(trade.symbol, []).append(trade)

    rows = []
    splits_by_symbol = _splits_by_symbol(_user_splits(session, current_user.id))
    for symbol in sorted(sold_symbols):
        trades = by_symbol.get(symbol, [])
        splits = splits_by_symbol.get(symbol, [])
        for step in sales_in_year([_as_input(t) for t in trades], year, splits):
            rows.append(_sale_row(step, symbol))
    return sorted(rows, key=lambda row: (row["trade_date"], row["symbol"]))


@router.get("/acb/history", response_model=list[AcbStepResponse])
def acb_history(symbol: str, session: SessionDep, current_user: CurrentUser):
    symbol = symbol.strip().upper()
    trades = _user_trades(session, current_user.id, symbol)
    splits = [
        _as_split_input(s) for s in _user_splits(session, current_user.id, symbol)
    ]
    steps = compute_acb([_as_input(t) for t in trades], splits)
    return [asdict(step) | {"currency": "CAD"} for step in steps]


@router.get("/holdings")
def holdings(session: SessionDep, current_user: CurrentUser):
    today = datetime.now(ZoneInfo("America/Toronto")).date()
    splits_by_symbol = _splits_by_symbol(_user_splits(session, current_user.id))
    by_symbol: dict[str, list[Trade]] = {}
    for trade in _user_trades(session, current_user.id):
        by_symbol.setdefault(trade.symbol, []).append(trade)

    currencies = {trades[0].currency for trades in by_symbol.values()}
    rates = latest_cad_rates(session, currencies, today)

    active = []
    for symbol in sorted(by_symbol):
        trades_for_symbol = by_symbol[symbol]
        steps = compute_acb(
            [_as_input(t) for t in trades_for_symbol],
            splits_by_symbol.get(symbol, []),
        )
        if not steps or steps[-1].shares_held_after == 0:
            continue
        active.append((symbol, trades_for_symbol[0].currency, steps[-1]))

    prices = last_prices(symbol for symbol, _, _ in active)

    rows = []
    for symbol, currency, last in active:
        cost = last.total_cost_after.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        row = {
            "symbol": symbol,
            "currency": currency,
            "shares": _text_or_none(last.shares_held_after),
            "price": None,
            "cost_cad": _text_or_none(cost),
            "market_value_cad": None,
            "gain_cad": None,
            "gain_pct": None,
            "weight_pct": None,
            "note": None,
        }
        try:
            price_result = prices[symbol]
            if isinstance(price_result, PriceUnavailable):
                raise price_result
            price = price_result
            if currency not in rates:
                raise RateUnavailable(f"no {currency} rate {today}")
            rate = rates[currency]
            value = (last.shares_held_after * price * rate).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            gain = value - cost
            row.update(
                {
                    "price": _text_or_none(price),
                    "market_value_cad": _text_or_none(value),
                    "gain_cad": _text_or_none(gain),
                    "gain_pct": _text_or_none(
                        (gain / cost * 100).quantize(
                            Decimal("0.01"), rounding=ROUND_HALF_UP
                        )
                    )
                    if cost
                    else None,
                }
            )
        except (PriceUnavailable, RateUnavailable) as error:
            row["note"] = str(error)
        rows.append(row)
    total = sum(
        (
            Decimal(row["market_value_cad"])
            for row in rows
            if row["market_value_cad"] is not None
        ),
        Decimal(0),
    )
    for row in rows:
        row["total_value_cad"] = _text_or_none(
            total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        )
        if row["market_value_cad"] is not None and total > 0:
            row["weight_pct"] = _text_or_none(
                (Decimal(row["market_value_cad"]) / total * 100).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
            )
    return rows
