"use client";

import { useState } from "react";
import { Button, Field, FormMessage, Select, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { today } from "@/lib/dates";
import { categoryTree, moneyFormatter, parseAmount, splitInstalment, useDebts, usePayBill, useRemoveBill, useSaveBill, type Bill, type FinanceSetup } from "./api";

function CategoryOptions({ setup, kind }: { setup: FinanceSetup; kind: "expense" | "income" }) {
  return (
    <>
      {categoryTree(setup.categories, kind).map(({ parent, children }) => (
        <optgroup key={parent.id} label={parent.name}>
          <option value={parent.id}>{parent.name}</option>
          {children.map((c) => (
            <option key={c.id} value={c.id}>
              {parent.name} › {c.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

/** Adds or changes a bill that comes every month, such as rent, a phone plan or a loan's EMI. */
export function BillSheet({ setup, bill, onClose }: { setup: FinanceSetup; bill: Bill | null; onClose: () => void }) {
  const save = useSaveBill();
  const remove = useRemoveBill();
  const { data: debts = [] } = useDebts();
  const loans = debts.filter((d) => d.direction === "owe" && (!d.closedOn || d.id === bill?.debtId));
  const accounts = setup.accounts.filter((a) => !a.archivedOn || a.id === bill?.accountId);

  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [dueDay, setDueDay] = useState(bill ? String(bill.dueDay) : "");
  const [debtId, setDebtId] = useState(bill?.debtId ?? "");
  const [categoryId, setCategoryId] = useState(bill?.categoryId ?? "");
  const [accountId, setAccountId] = useState(bill?.accountId ?? accounts[0]?.id ?? "");
  const [note, setNote] = useState(bill?.note ?? "");
  const [error, setError] = useState("");

  function chooseDebt(id: string) {
    setDebtId(id);
    // A loan's own EMI and day fill in the bill, when they are known.
    const d = debts.find((x) => x.id === id);
    if (d && !bill) {
      if (!name.trim()) setName(`${d.name} EMI`);
      if (!amount && d.emiAmount) setAmount(String(d.emiAmount));
      if (!dueDay && d.emiDay) setDueDay(String(d.emiDay));
    }
  }

  function submit() {
    const value = parseAmount(amount);
    const day = Number(dueDay);
    if (!name.trim()) return setError("Give the bill a name, for example Rent or Phone.");
    if (value === null) return setError("Enter the usual amount, for example 5,200.");
    if (!Number.isInteger(day) || day < 1 || day > 31) return setError("Enter the day of the month it is due, from 1 to 31.");
    setError("");
    save.mutate(
      {
        id: bill?.id,
        name: name.trim(),
        amount: value,
        dueDay: day,
        accountId: accountId || null,
        categoryId: debtId ? null : categoryId || null,
        debtId: debtId || null,
        note: note.trim(),
        active: bill?.active ?? true,
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
    );
  }

  return (
    <Sheet
      title={bill ? "Change bill" : "Add a bill"}
      onClose={onClose}
      footer={
        <>
          {bill && (
            <Button className="mr-auto" onClick={() => remove.mutate(bill.id, { onSuccess: onClose, onError: (e) => setError(e.message) })}>
              {bill.active ? "Stop" : "Delete"}
            </Button>
          )}
          {bill && !bill.active && (
            <Button
              onClick={() =>
                save.mutate(
                  {
                    id: bill.id,
                    name: bill.name,
                    amount: bill.amount,
                    dueDay: bill.dueDay,
                    accountId: bill.accountId,
                    categoryId: bill.categoryId,
                    debtId: bill.debtId,
                    note: bill.note,
                    active: true,
                  },
                  { onSuccess: onClose },
                )
              }
            >
              Start again
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      {loans.length > 0 && (
        <Select id="bill-debt" label="Is it a loan's EMI?" value={debtId} onChange={(e) => chooseDebt(e.target.value)}>
          <option value="">No, an ordinary bill</option>
          {loans.map((d) => (
            <option key={d.id} value={d.id}>
              Yes, {d.name}
            </option>
          ))}
        </Select>
      )}
      <Field id="bill-name" label="Name" placeholder="For example Rent, Phone or Netflix" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex gap-3">
        <Field id="bill-amount" label={`Usual amount (${setup.settings.currency})`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field id="bill-day" label="Due on day" inputMode="numeric" placeholder="1 to 31" value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
      </div>
      {!debtId && (
        <Select id="bill-category" label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Not sorted</option>
          <CategoryOptions setup={setup} kind="expense" />
        </Select>
      )}
      <Select id="bill-account" label="Usually paid from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
        <option value="">Choose when paying</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </Select>
      <p className="text-[13px] text-muted">
        {debtId
          ? "Paying it repays the loan: the principal brings down what is left and only the interest counts as spending."
          : "Day 29, 30 or 31 falls on the last day of shorter months. Bills not yet paid this month come off what is safe to spend."}
      </p>
      <TextArea id="bill-note" label="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormMessage text={error} />
    </Sheet>
  );
}

/** Records paying a bill. For a loan's EMI the payment is split into principal and interest. */
export function PayBillSheet({ setup, bill, onClose }: { setup: FinanceSetup; bill: Bill; onClose: () => void }) {
  const pay = usePayBill();
  const { data: debts = [] } = useDebts();
  const format = moneyFormatter(setup.settings);
  const debt = debts.find((d) => d.id === bill.debtId);
  const accounts = setup.accounts.filter((a) => !a.archivedOn);
  const suggested = debt ? splitInstalment(debt.outstanding, debt.interestRate, bill.amount) : null;
  const guess = setup.categories.find((c) => c.kind === "expense" && !c.archivedOn && /interest|emi/i.test(c.name));

  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(bill.accountId && accounts.some((a) => a.id === bill.accountId) ? bill.accountId : (accounts[0]?.id ?? ""));
  const [amount, setAmount] = useState(String(suggested ? suggested.principal : bill.amount));
  const [interest, setInterest] = useState(suggested?.interest ? String(suggested.interest) : "");
  const [categoryId, setCategoryId] = useState(guess?.id ?? "");
  const [error, setError] = useState("");

  function submit() {
    const value = amount.trim() === "" ? 0 : parseAmount(amount);
    const extra = bill.debtId && interest.trim() ? parseAmount(interest) : 0;
    if (value === null || extra === null) return setError("Use positive amounts, for example 5,200.");
    if (!value && !extra) return setError("Enter the amount paid.");
    if (debt && value > debt.outstanding) return setError(`That is more than the ${format(debt.outstanding)} left on ${debt.name}.`);
    if (extra && !categoryId) return setError("Choose a spending category for the interest.");
    if (!accountId) return setError("Add an account first.");
    if (date > today()) return setError("The date cannot be in the future.");
    setError("");
    pay.mutate(
      { id: bill.id, date, accountId, amount: value, interest: extra || undefined, interestCategoryId: extra ? categoryId : undefined },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
    );
  }

  return (
    <Sheet
      title={`Pay ${bill.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={pay.isPending} onClick={submit}>
            Paid
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <Field id="pay-date" label="Date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Select id="pay-account" label="Paid from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </div>
      <Field
        id="pay-amount"
        label={debt ? `Principal (${setup.settings.currency})` : `Amount (${setup.settings.currency})`}
        hint={debt ? `Brings down the ${format(debt.outstanding)} left on ${debt.name}. Not counted as spending.` : undefined}
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      {debt && (
        <>
          <Field
            id="pay-interest"
            label={`Interest (${setup.settings.currency})`}
            hint={`Counted as spending.${suggested && debt.interestRate ? ` Suggested at ${debt.interestRate}% a year; check it against your statement.` : ""}`}
            inputMode="decimal"
            placeholder="None"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
          />
          {interest.trim() !== "" && (
            <Select id="pay-category" label="Interest category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Choose</option>
              <CategoryOptions setup={setup} kind="expense" />
            </Select>
          )}
        </>
      )}
      <FormMessage text={error} />
    </Sheet>
  );
}
