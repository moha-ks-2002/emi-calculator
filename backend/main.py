"""EMI calculator API (FastAPI + SQLite)."""
import os
import sqlite3
from contextlib import asynccontextmanager, closing

from fastapi import FastAPI
from pydantic import BaseModel, Field

DB_PATH = os.environ.get("EMI_DB_PATH", os.path.join(os.path.dirname(__file__), "emi.db"))


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with closing(get_conn()) as conn, conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS calculations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                amount REAL NOT NULL,
                annual_rate REAL NOT NULL,
                tenure_months INTEGER NOT NULL,
                emi REAL NOT NULL,
                total_interest REAL NOT NULL,
                total_payment REAL NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="EMI Calculator API", lifespan=lifespan)


class EmiRequest(BaseModel):
    amount: float = Field(gt=0, le=1_000_000_000, description="Loan amount")
    annual_rate: float = Field(ge=0, le=50, description="Annual interest rate in %")
    tenure_months: int = Field(ge=1, le=480, description="Tenure in months")


class EmiResponse(BaseModel):
    emi: float
    total_interest: float
    total_payment: float


def calculate_emi(amount: float, annual_rate: float, tenure_months: int) -> EmiResponse:
    """EMI = P * r * (1+r)^n / ((1+r)^n - 1), with r = annual_rate / 12 / 100."""
    r = annual_rate / 12 / 100
    if r == 0:
        emi = amount / tenure_months
    else:
        growth = (1 + r) ** tenure_months
        emi = amount * r * growth / (growth - 1)
    total_payment = emi * tenure_months
    return EmiResponse(
        emi=round(emi, 2),
        total_interest=round(total_payment - amount, 2),
        total_payment=round(total_payment, 2),
    )


@app.post("/api/emi", response_model=EmiResponse)
def emi(req: EmiRequest):
    result = calculate_emi(req.amount, req.annual_rate, req.tenure_months)
    with closing(get_conn()) as conn, conn:
        conn.execute(
            "INSERT INTO calculations (amount, annual_rate, tenure_months, emi, total_interest, total_payment)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (req.amount, req.annual_rate, req.tenure_months, result.emi, result.total_interest, result.total_payment),
        )
    return result


@app.get("/api/history")
def history(limit: int = 5):
    limit = max(1, min(limit, 50))
    with closing(get_conn()) as conn:
        rows = conn.execute(
            "SELECT id, amount, annual_rate, tenure_months, emi, total_interest, created_at"
            " FROM calculations ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [dict(r) for r in rows]
