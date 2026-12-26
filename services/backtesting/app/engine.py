"""Quantitative backtesting engine using strict decimal.Decimal arithmetic.

Strictly HYPOTHETICAL / educational simulation — NO personalized buy/sell advice.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP, getcontext
from typing import List, Literal, Optional

getcontext().prec = 28

ZERO = Decimal("0")
ONE = Decimal("1")
HUNDRED = Decimal("100")

StrategyType = Literal["SMA_CROSSOVER", "MEAN_REVERSION"]


def _fmt(val: Decimal, places: int = 4) -> str:
    quant = Decimal("1").scaleb(-places)
    return str(val.quantize(quant, rounding=ROUND_HALF_UP))


def _quantize_qty(raw_qty: Decimal, precision: int) -> Decimal:
    if raw_qty <= ZERO:
        return ZERO
    quant = Decimal("1").scaleb(-precision) if precision > 0 else Decimal("1")
    return raw_qty.quantize(quant, rounding=ROUND_DOWN)


@dataclass
class CandleInput:
    date: str
    open: str
    high: str
    low: str
    close: str
    volume: str


@dataclass
class BacktestConfig:
    symbol: str
    strategy_type: StrategyType
    candles: List[CandleInput]
    initial_capital: str
    fee_pct: str = "0.15"
    slippage_pct: str = "0.05"
    fast_window: int = 5
    slow_window: int = 15
    mean_reversion_drop_pct: str = "1.5"
    quantity_precision: int = 0


def _sma(closes: List[Decimal], end_idx: int, period: int) -> Optional[Decimal]:
    if end_idx + 1 < period or period <= 0:
        return None
    window = closes[end_idx + 1 - period : end_idx + 1]
    return sum(window, ZERO) / Decimal(period)


def run_backtest(cfg: BacktestConfig) -> dict:
    if len(cfg.candles) < 5:
        raise ValueError("At least 5 candles are required for backtesting.")

    initial_capital = Decimal(cfg.initial_capital)
    if initial_capital <= ZERO:
        raise ValueError("initial_capital must be positive.")

    fee_rate = Decimal(cfg.fee_pct) / HUNDRED
    slippage_rate = Decimal(cfg.slippage_pct) / HUNDRED
    drop_threshold = Decimal(cfg.mean_reversion_drop_pct) / HUNDRED

    closes = [Decimal(c.close) for c in cfg.candles]
    cash = initial_capital
    qty = ZERO
    entry_price_eff = ZERO
    entry_date = ""
    entry_fee = ZERO

    peak_equity = initial_capital
    max_drawdown_pct = ZERO

    trades: List[dict] = []
    equity_curve: List[dict] = []
    gross_profit = ZERO
    gross_loss_abs = ZERO
    winning_trades = 0
    losing_trades = 0

    for i, candle in enumerate(cfg.candles):
        close = closes[i]
        buy_signal = False
        sell_signal = False

        if cfg.strategy_type == "SMA_CROSSOVER":
            if i > 0:
                fast_prev = _sma(closes, i - 1, cfg.fast_window)
                slow_prev = _sma(closes, i - 1, cfg.slow_window)
                fast_curr = _sma(closes, i, cfg.fast_window)
                slow_curr = _sma(closes, i, cfg.slow_window)
                if (
                    fast_prev is not None
                    and slow_prev is not None
                    and fast_curr is not None
                    and slow_curr is not None
                ):
                    if fast_prev <= slow_prev and fast_curr > slow_curr:
                        buy_signal = True
                    elif fast_prev >= slow_prev and fast_curr < slow_curr:
                        sell_signal = True
        elif cfg.strategy_type == "MEAN_REVERSION":
            ma = _sma(closes, i, cfg.slow_window)
            if ma is not None and ma > ZERO:
                if close <= ma * (ONE - drop_threshold):
                    buy_signal = True
                elif close >= ma:
                    sell_signal = True

        # Entry (long-only, no leverage/margin)
        if qty == ZERO and buy_signal and cash > ZERO:
            eff_buy_price = close * (ONE + slippage_rate)
            cost_per_unit = eff_buy_price * (ONE + fee_rate)
            if cost_per_unit > ZERO:
                planned_qty = _quantize_qty(cash / cost_per_unit, cfg.quantity_precision)
                if planned_qty > ZERO:
                    notional = planned_qty * eff_buy_price
                    fee = notional * fee_rate
                    total_cost = notional + fee
                    if total_cost <= cash:
                        cash -= total_cost
                        qty = planned_qty
                        entry_price_eff = eff_buy_price
                        entry_date = candle.date
                        entry_fee = fee

        # Exit (sell signal or final candle liquidation for clean accounting)
        elif qty > ZERO and (sell_signal or i == len(cfg.candles) - 1):
            eff_sell_price = close * (ONE - slippage_rate)
            proceeds = qty * eff_sell_price
            exit_fee = proceeds * fee_rate
            net_proceeds = proceeds - exit_fee
            cost_basis = qty * entry_price_eff + entry_fee
            net_pnl = net_proceeds - cost_basis
            ret_pct = (net_pnl / cost_basis * HUNDRED) if cost_basis > ZERO else ZERO
            cash += net_proceeds

            if net_pnl > ZERO:
                winning_trades += 1
                gross_profit += net_pnl
            elif net_pnl < ZERO:
                losing_trades += 1
                gross_loss_abs += abs(net_pnl)

            trades.append(
                {
                    "entryDate": entry_date,
                    "exitDate": candle.date,
                    "entryPrice": _fmt(entry_price_eff, 4),
                    "exitPrice": _fmt(eff_sell_price, 4),
                    "quantity": _fmt(qty, cfg.quantity_precision),
                    "feesPaid": _fmt(entry_fee + exit_fee, 4),
                    "netPnl": _fmt(net_pnl, 4),
                    "returnPct": _fmt(ret_pct, 4),
                }
            )
            qty = ZERO
            entry_price_eff = ZERO
            entry_date = ""
            entry_fee = ZERO

        equity = cash + (qty * close)
        if equity > peak_equity:
            peak_equity = equity
        dd_pct = ((peak_equity - equity) / peak_equity * HUNDRED) if peak_equity > ZERO else ZERO
        if dd_pct > max_drawdown_pct:
            max_drawdown_pct = dd_pct

        equity_curve.append(
            {
                "date": candle.date,
                "equity": _fmt(equity, 4),
                "drawdownPct": _fmt(dd_pct, 4),
                "positionOpen": qty > ZERO,
            }
        )

    final_equity = cash + (qty * closes[-1])
    total_return_pct = (final_equity - initial_capital) / initial_capital * HUNDRED
    total_trades = len(trades)
    win_rate_pct = (Decimal(winning_trades) / Decimal(total_trades) * HUNDRED) if total_trades > 0 else ZERO
    profit_factor = _fmt(gross_profit / gross_loss_abs, 4) if gross_loss_abs > ZERO else None

    return {
        "finalEquity": _fmt(final_equity, 4),
        "totalReturnPct": _fmt(total_return_pct, 4),
        "maxDrawdownPct": _fmt(max_drawdown_pct, 4),
        "winRatePct": _fmt(win_rate_pct, 4),
        "profitFactor": profit_factor,
        "totalTrades": total_trades,
        "winningTrades": winning_trades,
        "losingTrades": losing_trades,
        "trades": trades,
        "equityCurve": equity_curve,
    }
