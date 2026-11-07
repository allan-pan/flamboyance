from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal


@dataclass(frozen=True)
class TradeInput:
    trade_date: date
    trade: str
    quantity: Decimal
    price: Decimal
    commission: Decimal = Decimal(0)
    created_at: datetime | None = None


@dataclass(frozen=True)
class SplitInput:
    ex_date: date
    numerator: int
    denominator: int
    created_at: datetime


class Oversold(Exception):
    def __init__(self, trade: TradeInput, shares_before: Decimal):
        self.trade = trade
        self.shares_before = shares_before


@dataclass(frozen=True)
class AcbStep:
    trade_date: date
    trade: str
    quantity: Decimal
    price: Decimal
    commission: Decimal
    shares_held_after: Decimal
    total_cost_after: Decimal
    cost_per_share_after: Decimal | None
    cost_of_shares_sold: Decimal | None
    realized_gain: Decimal | None
    ratio: str | None = None


def compute_acb(
    trades: list[TradeInput], splits: list[SplitInput] = ()
) -> list[AcbStep]:
    split_on = {s.ex_date: s for s in splits}

    def phase(trade: TradeInput) -> int:
        split = split_on.get(trade.trade_date)
        if split is None:
            return 0
        if trade.created_at is not None and trade.created_at < split.created_at:
            return 0
        return 2

    events = [(t.trade_date, phase(t), 0 if t.trade == "buy" else 1, t) for t in trades]
    events += [(s.ex_date, 1, 0, s) for s in splits]
    events.sort(key=lambda event: event[:3])

    shares_held = Decimal(0)
    total_cost = Decimal(0)
    steps = []

    for _, _, _, event in events:
        if isinstance(event, SplitInput):
            if shares_held == 0:
                continue
            new_shares = (
                shares_held * Decimal(event.numerator) / Decimal(event.denominator)
            )
            steps.append(
                AcbStep(
                    trade_date=event.ex_date,
                    trade="split",
                    quantity=new_shares - shares_held,
                    price=Decimal(0),
                    commission=Decimal(0),
                    shares_held_after=new_shares,
                    total_cost_after=total_cost,
                    cost_per_share_after=total_cost / new_shares,
                    cost_of_shares_sold=None,
                    realized_gain=None,
                    ratio=f"{event.numerator}:{event.denominator}",
                )
            )
            shares_held = new_shares
            continue

        trade = event
        if trade.trade == "buy":
            total_cost += trade.quantity * trade.price + trade.commission
            shares_held += trade.quantity
            cost_of_shares_sold = None
            realized_gain = None
        else:
            if trade.quantity > shares_held:
                raise Oversold(trade, shares_held)
            cost_of_shares_sold = total_cost * trade.quantity / shares_held
            proceeds = trade.quantity * trade.price - trade.commission
            realized_gain = proceeds - cost_of_shares_sold
            total_cost -= cost_of_shares_sold
            shares_held -= trade.quantity

        steps.append(
            AcbStep(
                trade_date=trade.trade_date,
                trade=trade.trade,
                quantity=trade.quantity,
                price=trade.price,
                commission=trade.commission,
                shares_held_after=shares_held,
                total_cost_after=total_cost,
                cost_per_share_after=total_cost / shares_held if shares_held else None,
                cost_of_shares_sold=cost_of_shares_sold,
                realized_gain=realized_gain,
            )
        )
    return steps


def sales_in_year(
    trades: list[TradeInput], year: int, splits: list[SplitInput] = ()
) -> list[AcbStep]:
    cutoff = date(year, 12, 31)
    steps = compute_acb(
        [t for t in trades if t.trade_date <= cutoff],
        [s for s in splits if s.ex_date <= cutoff],
    )
    return [s for s in steps if s.trade == "sell" and s.trade_date.year == year]
