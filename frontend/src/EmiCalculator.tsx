import { useEffect, useState } from "react";

type Unit = "years" | "months";

interface EmiResult {
  emi: number;
  total_interest: number;
  total_payment: number;
}

interface HistoryItem {
  id: number;
  amount: number;
  annual_rate: number;
  tenure_months: number;
  emi: number;
}

// Keep in sync with the limits in backend/main.py
const LIMITS = { amount: [1_000, 1_000_000_000], rate: [0, 50], months: [1, 480] } as const;

const money = (n: number) =>
  n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

function validate(amount: string, rate: string, tenure: string, unit: Unit) {
  const errors: Partial<Record<"amount" | "rate" | "tenure", string>> = {};
  const a = Number(amount);
  const r = Number(rate);
  const t = Number(tenure);
  const months = unit === "years" ? t * 12 : t;

  if (amount.trim() === "" || Number.isNaN(a)) errors.amount = "Enter the loan amount.";
  else if (a < LIMITS.amount[0] || a > LIMITS.amount[1])
    errors.amount = `Amount must be between ${money(LIMITS.amount[0])} and ${money(LIMITS.amount[1])}.`;

  if (rate.trim() === "" || Number.isNaN(r)) errors.rate = "Enter the yearly interest rate.";
  else if (r < LIMITS.rate[0] || r > LIMITS.rate[1])
    errors.rate = `Rate must be between ${LIMITS.rate[0]}% and ${LIMITS.rate[1]}%.`;

  if (tenure.trim() === "" || Number.isNaN(t)) errors.tenure = "Enter the loan tenure.";
  else if (!Number.isInteger(months) || months < LIMITS.months[0] || months > LIMITS.months[1])
    errors.tenure = `Tenure must be a whole number of months, from 1 to ${LIMITS.months[1]} (40 years).`;

  return { errors, values: { amount: a, annual_rate: r, tenure_months: months } };
}

function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  suffix?: React.ReactNode;
  step?: string;
}) {
  const { id, label, value, onChange, error, suffix, step } = props;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-md border bg-white px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-principal ${
            error ? "border-red-600" : "border-ink/20"
          }`}
        />
        {suffix}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export default function EmiCalculator() {
  const [amount, setAmount] = useState("1000000");
  const [rate, setRate] = useState("8.5");
  const [tenure, setTenure] = useState("20");
  const [unit, setUnit] = useState<Unit>("years");
  const [result, setResult] = useState<EmiResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const { errors, values } = validate(amount, rate, tenure, unit);
  const isValid = Object.keys(errors).length === 0;

  const loadHistory = () =>
    fetch("/api/history")
      .then((r) => (r.ok ? r.json() : []))
      .then(setHistory)
      .catch(() => {});

  useEffect(() => {
    loadHistory();
  }, []);

  // Recalculate (debounced) whenever inputs change and are valid.
  useEffect(() => {
    if (!isValid) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/emi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("The server rejected these values.");
        setResult(await res.json());
        setApiError(null);
        loadHistory();
      } catch (e) {
        if ((e as Error).name !== "AbortError")
          setApiError("Could not reach the calculator service. Check that the backend is running on port 8000.");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, rate, tenure, unit]);

  const interestShare = result ? (result.total_interest / result.total_payment) * 100 : 0;

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold tracking-tight">Loan EMI calculator</h1>
      <p className="mt-1 text-ink/70">See what you will pay each month, and how much of the total is interest.</p>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <div className="space-y-5">
          <Field id="amount" label="Loan amount (₹)" value={amount} onChange={setAmount} error={errors.amount} step="1000" />
          <Field id="rate" label="Interest rate (% per year)" value={rate} onChange={setRate} error={errors.rate} step="0.05" />
          <Field
            id="tenure"
            label="Tenure"
            value={tenure}
            onChange={setTenure}
            error={errors.tenure}
            suffix={
              <select
                aria-label="Tenure unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as Unit)}
                className="rounded-md border border-ink/20 bg-white px-2 focus-visible:ring-2 focus-visible:ring-principal"
              >
                <option value="years">years</option>
                <option value="months">months</option>
              </select>
            }
          />
        </div>

        <div aria-live="polite" className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-ink/10">
          {apiError ? (
            <p className="text-red-700">{apiError}</p>
          ) : result ? (
            <>
              <p className="text-sm text-ink/70">Monthly EMI</p>
              <p className="text-4xl font-semibold tabular-nums">{money(result.emi)}</p>

              <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-ink/10" role="img"
                aria-label={`${(100 - interestShare).toFixed(0)}% principal, ${interestShare.toFixed(0)}% interest`}>
                <div className="bg-principal" style={{ width: `${100 - interestShare}%` }} />
                <div className="bg-interest" style={{ width: `${interestShare}%` }} />
              </div>

              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-2">
                    <span className="inline-block size-2.5 rounded-full bg-interest" /> Total interest
                  </dt>
                  <dd className="font-medium tabular-nums">{money(result.total_interest)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-2">
                    <span className="inline-block size-2.5 rounded-full bg-principal" /> Principal
                  </dt>
                  <dd className="font-medium tabular-nums">{money(values.amount)}</dd>
                </div>
                <div className="flex justify-between border-t border-ink/10 pt-2">
                  <dt>Total payment</dt>
                  <dd className="font-medium tabular-nums">{money(result.total_payment)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-ink/70">Fix the highlighted fields to see your EMI.</p>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="mt-10">
          <h2 className="text-lg font-medium">Recent calculations</h2>
          <ul className="mt-2 divide-y divide-ink/10 rounded-lg bg-white ring-1 ring-ink/10">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap justify-between gap-2 px-4 py-2 text-sm">
                <span>
                  {money(h.amount)} at {h.annual_rate}% for {h.tenure_months} months
                </span>
                <span className="font-medium tabular-nums">{money(h.emi)} / month</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
