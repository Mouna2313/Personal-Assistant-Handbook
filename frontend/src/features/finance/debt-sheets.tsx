"use client";

import { useState } from "react";
import { Button, Field, FormMessage, Select, Tabs, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, today } from "@/lib/dates";
import {
  categoryTree,
  emiFor,
  interestSoFar,
  moneyFormatter,
  parseAmount,
  splitInstalment,
  useAddDebtEntry,
  useCloseDebt,
  useDebts,
  useRemoveDebt,
  useSaveDebt,
  type Debt,
  type DebtDirection,
  type FinanceSetup,
} from "./api";

/** Reads an optional number field: "" is null, anything else must be a number. */
const optionalNumber = (text: string) => {
  const t = text.replace(/[,\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

/** Adds a loan, EMI or money lent, or changes one. */
export function DebtSheet({
  setup,
  debt,
  direction: startDirection,
  parentId: startParent = null,
  onClose,
}: {
  setup: FinanceSetup;
  debt: Debt | null;
  direction: DebtDirection;
  /** For a new item of this debt. */
  parentId?: string | null;
  onClose: () => void;
}) {
  const save = useSaveDebt();
  const { data: debts = [] } = useDebts();
  const remove = useRemoveDebt();
  const format = moneyFormatter(setup.settings);
  const accounts = setup.accounts.filter((a) => !a.archivedOn);

  const startParentDebt = debts.find((d) => d.id === startParent);
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? startParentDebt?.direction ?? startDirection);
  const [parentId, setParentId] = useState(debt?.parentId ?? startParent ?? "");
  const [name, setName] = useState(debt?.name ?? "");
  const [counterparty, setCounterparty] = useState(debt?.counterparty ?? startParentDebt?.counterparty ?? "");
  const [startDate, setStartDate] = useState(debt?.startDate ?? startParentDebt?.startDate ?? today());
  const [opening, setOpening] = useState(debt ? String(debt.openingAmount || "") : "");
  const [original, setOriginal] = useState(debt?.originalAmount ? String(debt.originalAmount) : "");
  const [moveAccount, setMoveAccount] = useState("");
  const [moveAmount, setMoveAmount] = useState("");
  const [rate, setRate] = useState(debt?.interestRate != null ? String(debt.interestRate) : "");
  const [emi, setEmi] = useState(debt?.emiAmount != null ? String(debt.emiAmount) : "");
  const [emiDay, setEmiDay] = useState(debt?.emiDay ? String(debt.emiDay) : "");
  const [tenure, setTenure] = useState(debt?.tenureMonths ? String(debt.tenureMonths) : "");
  const [note, setNote] = useState(debt?.note ?? "");
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? "");
  const [error, setError] = useState("");

  const owe = direction === "owe";
  // A debt can be one item of another, such as one piece of jewellery in a pledge, unless it has items of its own.
  const hasItems = !!debt && debts.some((d) => d.parentId === debt.id);
  const parents = debts.filter((d) => !d.parentId && !d.closedOn && d.direction === direction && d.id !== debt?.id);
  const parent = debts.find((d) => d.id === parentId);
  const principalForEmi = (optionalNumber(opening) || 0) + (optionalNumber(moveAmount) || 0) || debt?.principal || 0;

  function workOutEmi() {
    const r = optionalNumber(rate);
    const n = optionalNumber(tenure);
    if (!principalForEmi || r === null || Number.isNaN(r) || !n) return setError("Fill in the amount, the interest rate and the number of months first.");
    setError("");
    setEmi(String(emiFor(principalForEmi, r, n)));
  }

  function submit() {
    const openingAmount = optionalNumber(opening);
    const originalAmount = optionalNumber(original);
    const interestRate = optionalNumber(rate);
    const emiAmount = optionalNumber(emi);
    const day = optionalNumber(emiDay);
    const months = optionalNumber(tenure);
    const startAmount = moveAmount ? parseAmount(moveAmount) : null;
    if (!name.trim()) return setError(owe ? "Give it a name, for example Bike loan." : "Give it a name, for example Lent to Jemimah.");
    if ([openingAmount, originalAmount, interestRate, emiAmount, day, months].some((n) => Number.isNaN(n))) return setError("Use numbers only in the amount fields.");
    if (openingAmount !== null && openingAmount < 0) return setError("The amount already owed cannot be below zero.");
    if (originalAmount !== null && originalAmount < (openingAmount ?? 0)) return setError(`The full amount first ${owe ? "borrowed" : "lent"} cannot be less than what is owed now.`);
    if (moveAmount && startAmount === null) return setError("Enter the amount that moved, or leave it empty.");
    if (startAmount && !moveAccount) return setError("Choose the account the money moved through.");
    if (!debt && !openingAmount && !startAmount && parentId) return setError("Enter how much this item is for.");
    if (day !== null && (day < 1 || day > 28 || !Number.isInteger(day))) return setError("The due day is a day of the month, 1 to 28.");
    if (startDate > today()) return setError("The start date cannot be in the future.");
    setError("");
    save.mutate(
      {
        id: debt?.id,
        direction,
        name: name.trim(),
        counterparty: counterparty.trim(),
        openingAmount: openingAmount ?? 0,
        originalAmount: originalAmount || null,
        interestRate,
        emiAmount,
        emiDay: day,
        tenureMonths: months,
        startDate,
        note: note.trim(),
        parentId: parentId || null,
        dueDate: dueDate || null,
        ...(!debt && startAmount ? { startAccountId: moveAccount, startAmount } : {}),
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
    );
  }

  return (
    <Sheet
      title={debt ? (debt.parentId ? "Change item" : "Change debt") : parent ? `Add an item to ${parent.name}` : owe ? "Add a loan or EMI" : "Add money lent"}
      onClose={onClose}
      footer={
        <>
          {debt && (
            <Button className="mr-auto" onClick={() => remove.mutate(debt.id, { onSuccess: onClose, onError: (e) => setError(e.message) })}>
              Delete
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
      {!debt && !startParent && (
        <Tabs
          label="Kind of debt"
          options={[
            { value: "owe", label: "You owe" },
            { value: "owed", label: "Owed to you" },
          ]}
          value={direction}
          onChange={setDirection}
        />
      )}
      {!hasItems && parents.length > 0 && (
        <Select id="debt-parent" label="Part of another debt (optional)" value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Nothing, it is a debt of its own</option>
          {parents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      )}
      <Field
        id="debt-name"
        label="Name"
        placeholder={parentId ? "For example 2 sovereign chain" : owe ? "For example Bike loan or Credit card" : "For example Lent to Jemimah"}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="flex gap-3">
        <Field id="debt-with" label={owe ? "Lender" : "Borrowed by"} placeholder={owe ? "A bank or a person" : "A person"} value={counterparty} onChange={(e) => setCounterparty(e.target.value)} />
        <Field id="debt-start" label="Started on" type="date" max={today()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </div>

      <Field
        id="debt-opening"
        label={`${owe ? "Already owed" : "Already owed to you"} (${setup.settings.currency})`}
        hint={
          debt
            ? undefined
            : parentId
              ? "What this item is pledged or borrowed for."
              : "What is left today, without any money moving through your accounts now. Leave it empty for a debt you add items to."
        }
        inputMode="decimal"
        value={opening}
        onChange={(e) => setOpening(e.target.value)}
      />
      {!parentId && (
        <Field
          id="debt-original"
          label={`${owe ? "Full loan amount" : "Full amount lent"} (${setup.settings.currency})`}
          hint={`If it began before you added it here, the amount first ${owe ? "borrowed" : "lent"}, so the bar shows the whole of it.`}
          inputMode="decimal"
          placeholder="Optional"
          value={original}
          onChange={(e) => setOriginal(e.target.value)}
        />
      )}
      {!debt && (
        <div className="flex gap-3">
          <Field
            id="debt-move"
            label={owe ? "Paid into an account now" : "Paid out of an account now"}
            inputMode="decimal"
            placeholder="Optional"
            value={moveAmount}
            onChange={(e) => setMoveAmount(e.target.value)}
          />
          <Select id="debt-move-account" label="Account" value={moveAccount} onChange={(e) => setMoveAccount(e.target.value)}>
            <option value="">Choose</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="flex gap-3">
        <Field id="debt-rate" label="Interest (% a year)" inputMode="decimal" placeholder="None" value={rate} onChange={(e) => setRate(e.target.value)} />
        {!parentId && <Field id="debt-tenure" label="Months in all" inputMode="numeric" placeholder="Optional" value={tenure} onChange={(e) => setTenure(e.target.value)} />}
      </div>
      {!parentId && (
        <div className="flex items-end gap-3">
          <Field id="debt-emi" label={`Monthly instalment (${setup.settings.currency})`} inputMode="decimal" placeholder="Optional" value={emi} onChange={(e) => setEmi(e.target.value)} />
          <Field id="debt-day" label="Due on day" inputMode="numeric" placeholder="1 to 28" value={emiDay} onChange={(e) => setEmiDay(e.target.value)} />
        </div>
      )}
      {owe && !parentId && (
        <Button variant="ghost" className="self-start" onClick={workOutEmi}>
          Work out the instalment{principalForEmi ? ` for ${format(principalForEmi)}` : ""}
        </Button>
      )}
      <Field id="debt-due" label="Repay by (optional)" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      <TextArea id="debt-note" label="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormMessage text={error} />
    </Sheet>
  );
}

/** Records a repayment, or more borrowed or lent, against a debt. */
export function DebtEntrySheet({
  setup,
  debt,
  type: startType,
  closeWhenPaid = false,
  onClose,
}: {
  setup: FinanceSetup;
  debt: Debt;
  type: "pay" | "more";
  /** Close the debt once this repayment clears it, as when a pledged item is taken back. */
  closeWhenPaid?: boolean;
  onClose: () => void;
}) {
  const add = useAddDebtEntry();
  const close = useCloseDebt();
  const format = moneyFormatter(setup.settings);
  const accounts = setup.accounts.filter((a) => !a.archivedOn);
  const owe = debt.direction === "owe";
  const interestKind = owe ? "expense" : "income";
  const interestTree = categoryTree(setup.categories, interestKind);
  // A category with "interest" or "EMI" in its name is the likely home for interest, if there is one.
  const guess = setup.categories.find((c) => c.kind === interestKind && !c.archivedOn && /interest|emi/i.test(c.name));

  const suggested = owe && debt.emiAmount ? splitInstalment(debt.outstanding, debt.interestRate, debt.emiAmount) : null;
  // With a rate and no instalment, clearing it takes what is left plus the interest built up so far.
  const building = interestSoFar(debt, today());
  const [type, setType] = useState<"pay" | "more">(startType);
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amount, setAmount] = useState(startType === "pay" ? (suggested ? String(suggested.principal) : building ? String(debt.outstanding) : "") : "");
  const [interest, setInterest] = useState(startType === "pay" ? (suggested?.interest ? String(suggested.interest) : building ? String(Math.round(building.soFar)) : "") : "");
  const [categoryId, setCategoryId] = useState(guess?.id ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const verb = type === "pay" ? (owe ? "Repayment" : "Repaid to you") : owe ? "Borrowed more" : "Lent more";

  function submit() {
    const principal = amount.trim() === "" ? 0 : parseAmount(amount);
    const interestValue = type === "pay" && interest.trim() !== "" ? parseAmount(interest) : 0;
    if (principal === null || interestValue === null) return setError("Use positive amounts, for example 3,500.");
    if (!principal && !interestValue) return setError("Enter the amount.");
    if (type === "pay" && principal > debt.outstanding) return setError(`That is more than the ${format(debt.outstanding)} left.`);
    if (interestValue && !categoryId) return setError(`Choose a ${owe ? "spending" : "income"} category for the interest.`);
    if (!accountId) return setError("Add an account first.");
    setError("");
    add.mutate(
      { debtId: debt.id, type, date, accountId, amount: principal, interest: interestValue || undefined, interestCategoryId: interestValue ? categoryId : undefined, note: note.trim() || undefined },
      {
        onSuccess: () => {
          if (closeWhenPaid && type === "pay" && principal >= debt.outstanding - 0.005) close.mutate({ id: debt.id, closed: true }, { onSettled: onClose });
          else onClose();
        },
        onError: (e) => setError(e.message),
      },
    );
  }

  return (
    <Sheet
      title={`${debt.name}: ${verb.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={add.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <Tabs
        label="What happened"
        options={[
          { value: "pay", label: owe ? "I repaid" : "They repaid" },
          { value: "more", label: owe ? "I borrowed more" : "I lent more" },
        ]}
        value={type}
        onChange={setType}
      />
      <p className="text-[13px] text-muted">
        {format(debt.outstanding)} left.{" "}
        {type === "pay"
          ? owe
            ? "The repayment leaves the account you choose."
            : "The money comes into the account you choose."
          : owe
            ? "The money comes into the account you choose."
            : "The money leaves the account you choose."}
      </p>
      <div className="flex gap-3">
        <Field id="entry-date" label="Date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Select id="entry-account" label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </div>
      <Field
        id="entry-amount"
        label={type === "pay" ? `Principal (${setup.settings.currency})` : `Amount (${setup.settings.currency})`}
        hint={type === "pay" ? "The part that brings down what is left. It is not counted as spending." : undefined}
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      {type === "pay" && (
        <>
          <Field
            id="entry-interest"
            label={`Interest (${setup.settings.currency})`}
            hint={`Counted as ${owe ? "spending" : "income"}.${suggested ? ` Suggested from a ${format(debt.emiAmount!)} instalment at ${debt.interestRate ?? 0}% a year; check it against your statement.` : building ? ` About ${format(building.soFar)} at ${debt.interestRate}% a year since ${formatDay(debt.startDate, { day: "numeric", month: "short", year: "numeric" })}; use what the lender asks for.` : ""}`}
            inputMode="decimal"
            placeholder="None"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
          />
          {interest.trim() !== "" && (
            <Select id="entry-category" label="Interest category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Choose</option>
              {interestTree.map(({ parent, children }) => (
                <optgroup key={parent.id} label={parent.name}>
                  <option value={parent.id}>{parent.name}</option>
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {parent.name} › {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          )}
        </>
      )}
      <TextArea id="entry-note" label="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormMessage text={error} />
    </Sheet>
  );
}
