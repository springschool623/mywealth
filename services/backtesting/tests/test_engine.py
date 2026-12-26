from decimal import Decimal

from fastapi.testclient import TestClient

from app.engine import BacktestConfig, CandleInput, run_backtest
from app.main import app


def _make_wave_candles(closes: list[str]) -> list[CandleInput]:
    return [
        CandleInput(
            date=f"2026-11-{i + 1:02d}" if i < 30 else f"2026-12-{i - 29:02d}",
            open=c,
            high=c,
            low=c,
            close=c,
            volume="10000",
        )
        for i, c in enumerate(closes)
    ]


def test_sma_crossover_uses_decimal_and_deducts_fees_slippage():
    # Flat -> sharp dip -> sharp rally -> drop to trigger crossover entry & exit
    closes = [
        "100", "100", "100", "100", "100",
        "98", "96", "94", "92", "90",
        "95", "100", "108", "115", "122",
        "125", "128", "120", "110", "100",
        "95", "92",
    ]
    res = run_backtest(
        BacktestConfig(
            symbol="TEST",
            strategy_type="SMA_CROSSOVER",
            candles=_make_wave_candles(closes),
            initial_capital="10000",
            fee_pct="0.15",
            slippage_pct="0.05",
            fast_window=2,
            slow_window=5,
            quantity_precision=0,
        )
    )
    assert isinstance(res["finalEquity"], str)
    assert isinstance(res["totalReturnPct"], str)
    assert res["totalTrades"] >= 1
    assert len(res["equityCurve"]) == len(closes)
    for t in res["trades"]:
        assert Decimal(t["feesPaid"]) > Decimal("0")
        assert Decimal(t["quantity"]) == Decimal(t["quantity"]).to_integral_value()


def test_mean_reversion_and_fastapi_endpoints():
    client = TestClient(app)
    health_res = client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json()["arithmetic"] == "decimal.Decimal"

    closes = [
        "100", "100", "100", "100", "100",
        "95", "94", "99", "102", "103",
        "96", "101",
    ]
    payload = {
        "symbol": "FPT",
        "strategyType": "MEAN_REVERSION",
        "candles": [
            {
                "date": f"2026-12-{i + 1:02d}",
                "open": c,
                "high": c,
                "low": c,
                "close": c,
                "volume": "1000",
            }
            for i, c in enumerate(closes)
        ],
        "initialCapital": "50000",
        "feePct": "0.10",
        "slippagePct": "0.05",
        "slowWindow": 5,
        "meanReversionDropPct": "2.0",
        "quantityPrecision": 0,
    }
    res = client.post("/backtest/run", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert body["engineSource"] == "PYTHON_FASTAPI"
    assert body["totalTrades"] >= 1
    assert Decimal(body["finalEquity"]) > Decimal("0")


def test_rejects_invalid_sma_windows():
    client = TestClient(app)
    candles = [
        {"date": f"2026-12-{i + 1:02d}", "open": "10", "high": "10", "low": "10", "close": "10", "volume": "1"}
        for i in range(6)
    ]
    res = client.post(
        "/backtest/run",
        json={
            "symbol": "BAD",
            "strategyType": "SMA_CROSSOVER",
            "candles": candles,
            "fastWindow": 10,
            "slowWindow": 5,
        },
    )
    assert res.status_code == 400
