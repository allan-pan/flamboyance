from dataclasses import dataclass
from datetime import date
from decimal import Decimal


@dataclass(frozen=True)
class TradeInput:
    trade_date: date
    trade: str  
    quantity: Decimal
    price: Decimal
    commission: Decimal = Decimal(0)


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

def time_order_key(trade_date: date, trade: str):
    return (trade_date, 0 if trade == "buy" else 1)


def compute_acb(trades: list[TradeInput]) -> list[AcbStep]:
    shares_held = Decimal(0)
    total_cost = Decimal(0)
    steps = []
 
    for trade in sorted(trades, key=lambda t: time_order_key(t.trade_date, t.trade)):
        if trade.trade == "buy":
            total_cost += trade.quantity * trade.price + trade.commission  # commission is part of cost
            shares_held += trade.quantity
            cost_of_shares_sold = None
            realized_gain = None
        else:
            if trade.quantity > shares_held:
                raise Oversold(trade, shares_held)
            cost_of_shares_sold = total_cost * trade.quantity / shares_held
            proceeds = trade.quantity * trade.price - trade.commission  # commission reduces proceeds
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



def sales_in_year(trades: list[TradeInput], year: int) -> list[AcbStep]:
    steps = compute_acb([t for t in trades if t.trade_date <= date(year, 12, 31)])
    return [s for s in steps if s.trade == "sell" and s.trade_date.year == year]