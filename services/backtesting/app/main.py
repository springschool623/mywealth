from __future__ import annotations

from typing import List, Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.engine import BacktestConfig, CandleInput, run_backtest

app = FastAPI(
    title="MyWealth Backtesting Engine",
    version="0.1.0",
    description="Stateless Python Decimal backtesting sidecar (strictly HYPOTHETICAL & educational).",
)


class CandlePayload(BaseModel):
    date: str
    open: str
    high: str
    low: str
    close: str
    volume: str


class BacktestRequestPayload(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    strategyType: Literal["SMA_CROSSOVER", "MEAN_REVERSION"] = "SMA_CROSSOVER"
    candles: List[CandlePayload] = Field(min_length=5)
    initialCapital: str = "100000000"
    feePct: str = "0.15"
    slippagePct: str = "0.05"
    fastWindow: int = Field(default=5, ge=2, le=30)
    slowWindow: int = Field(default=15, ge=5, le=60)
    meanReversionDropPct: str = "1.5"
    quantityPrecision: int = Field(default=0, ge=0, le=8)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "mywealth-backtesting-python",
        "arithmetic": "decimal.Decimal",
        "version": "0.1.0",
    }


@app.post("/backtest/run")
def backtest_run(payload: BacktestRequestPayload) -> dict:
    if payload.strategyType == "SMA_CROSSOVER" and payload.fastWindow >= payload.slowWindow:
        raise HTTPException(
            status_code=400,
            detail="fastWindow must be smaller than slowWindow for SMA_CROSSOVER.",
        )

    try:
        result = run_backtest(
            BacktestConfig(
                symbol=payload.symbol,
                strategy_type=payload.strategyType,
                candles=[
                    CandleInput(
                        date=c.date,
                        open=c.open,
                        high=c.high,
                        low=c.low,
                        close=c.close,
                        volume=c.volume,
                    )
                    for c in payload.candles
                ],
                initial_capital=payload.initialCapital,
                fee_pct=payload.feePct,
                slippage_pct=payload.slippagePct,
                fast_window=payload.fastWindow,
                slow_window=payload.slowWindow,
                mean_reversion_drop_pct=payload.meanReversionDropPct,
                quantity_precision=payload.quantityPrecision,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "symbol": payload.symbol.upper(),
        "strategyType": payload.strategyType,
        "engineSource": "PYTHON_FASTAPI",
        **result,
    }
