# Loan EMI Calculator

A small loan EMI calculator: React + TypeScript + Tailwind CSS on the front end, FastAPI (Python) and SQLite on the back end.

Enter a loan amount, yearly interest rate and tenure. You get the monthly EMI, total interest and total payment, plus a principal-vs-interest bar. Each calculation is saved to SQLite and the last five are shown.

**Formula:** `EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)`, where `r = annual rate / 12 / 100` and `n` = months. At 0% interest, `EMI = P / n`.

## Run in GitHub Codespaces

1. Push this repo to GitHub, then choose **Code → Codespaces → Create codespace on main**.
   The dev container installs Python and Node dependencies automatically.
2. Start the API (terminal 1):
   ```bash
   cd backend && uvicorn main:app --reload --port 8000
   ```
3. Start the app (terminal 2):
   ```bash
   cd frontend && npm run dev
   ```
4. Open the forwarded port **5173**.

## Validation

| Field | Allowed range |
|---|---|
| Amount | ₹1,000 – ₹1,000,000,000 |
| Rate | 0% – 50% per year |
| Tenure | 1 – 480 months (whole months; years are converted) |

The form checks these as you type. The API enforces the same rules (HTTP 422 on bad input).

## API

- `POST /api/emi` with `{ "amount", "annual_rate", "tenure_months" }` returns `{ emi, total_interest, total_payment }`
- `GET /api/history?limit=5` returns recent calculations

## Tests and build

```bash
cd backend && pytest
cd frontend && npm run build
```

## Structure

```
backend/    FastAPI app, SQLite storage, tests
frontend/   Vite + React + TypeScript + Tailwind v4
.devcontainer/   Codespaces setup
```
