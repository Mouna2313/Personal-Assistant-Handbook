"use client";

import { useState } from "react";
import { Button, Field, FormMessage, Select, Tabs, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, today } from "@/lib/dates";
import {
  categoryLabel,
  categoryTree,
  KINDS,
  moneyFormatter,
  parseAmount,
  useHistory,
  useRemoveTransaction,
  useSaveTransaction,
  type FinanceSetup,
  type HistoryEvent,
  type Transaction,
  type TransactionKind,
} from "./api";

const ACTION_WORD: Record<HistoryEvent["action"], string> = { create: "Added", update: "Changed", delete: "Deleted", restore: "Restored" };

/** What changed in one edit, in words, such as "amount ₹150 → ₹180". */
function changes(event: HistoryEvent, setup: FinanceSetup, format: (n: number) => string) {
  if (event.action !== "update" || !event.before || !event.after) return "";
  const name = (id: unknown) => setup.accounts.find((a) => a.id === id)?.name ?? "—";
  const show: Record<string, (v: unknown) => string> = {
    amount: (v) => format(Number(v)),
    accountId: name,
    toAccountId: name,
    categoryId: (v) => categoryLabel(setup.categories, (v as string) ?? null),
    date: (v) => formatDay(String(v), { day: "numeric", month: "short" }),
    tags: (v) => ((v as string[]) ?? []).join(", ") || "none",
  };
  const before = event.before as Record<string, unknown>;
  const after = event.after as Record<string, unknown>;
  return Object.keys(after)
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => `${k.replace("Id", "")} ${(show[k] ?? String)(before[k]) || "—"} → ${(show[k] ?? String)(after[k]) || "—"}`)
    .join("; ");
}

/** Adds a transaction, or changes or deletes one. */
export function TransactionSheet({
  setup,
  transaction,
  initial,
  payees,
  onClose,
}: {
  setup: FinanceSetup;
  transaction: Transaction | null;
  /** Starting values for a new one, such as the account being looked at. */
  initial?: Partial<Transaction>;
  payees: string[];
  onClose: () => void;
}) {
  const save = useSaveTransaction();
  const remove = useRemoveTransaction();
  const format = moneyFormatter(setup.settings);
  const start = transaction ?? initial ?? {};

  const usable = (id: string | null | undefined) => setup.accounts.filter((a) => !a.archivedOn || a.id === id);
  const firstAccount = usable(start.accountId)[0]?.id ?? "";

  const [kind, setKind] = useState<TransactionKind>(start.kind ?? "expense");
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : "");
  const [date, setDate] = useState(start.date ?? today());
  const [accountId, setAccountId] = useState(start.accountId ?? firstAccount);
  const [toAccountId, setToAccountId] = useState(start.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(start.categoryId ?? "");
  const [payee, setPayee] = useState(start.payee ?? "");
  const [tags, setTags] = useState((start.tags ?? []).join(", "));
  const [note, setNote] = useState(start.note ?? "");
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const history = useHistory(showHistory && transaction ? transaction.id : null);

  const tree = kind === "transfer" ? [] : categoryTree(setup.categories, kind, true).filter(({ parent }) => !parent.archivedOn || parent.id === categoryId || start.categoryId === parent.id);

  function changeKind(next: TransactionKind) {
    setKind(next);
    // A category belongs to one kind, so it is cleared when the kind changes.
    if (setup.categories.find((c) => c.id === categoryId)?.kind !== next) setCategoryId("");
  }

  function submit() {
    const value = parseAmount(amount);
    if (value === null) return setError("Enter how much, for example 150 or 1,250.50.");
    if (!accountId) return setError("Add an account first, under Money setup.");
    if (kind === "transfer" && (!toAccountId || toAccountId === accountId)) return setError("Choose a different account for the money to move to.");
    if (date > today()) return setError("The date cannot be in the future.");
    setError("");
    save.mutate(
      {
        id: transaction?.id,
        date,
        kind,
        amount: value,
        accountId,
        toAccountId: kind === "transfer" ? toAccountId : null,
        categoryId: kind === "transfer" ? null : categoryId || null,
        payee: payee.trim(),
        note: note.trim(),
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      title={transaction ? "Change transaction" : "Add a transaction"}
      onClose={onClose}
      footer={
        <>
          {transaction && (
            <Button
              className="mr-auto"
              onClick={() => {
                remove.mutate(transaction.id);
                onClose();
              }}
            >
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
      <Tabs label="Kind of transaction" options={KINDS} value={kind} onChange={changeKind} />

      <div className="flex gap-3">
        <Field
          id="tx-amount"
          label={`Amount (${setup.settings.currency})`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoFocus={!transaction}
        />
        <Field id="tx-date" label="Date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="flex gap-3">
        <Select id="tx-account" label={kind === "transfer" ? "From account" : kind === "income" ? "Into account" : "Paid from"} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {usable(accountId).length === 0 && <option value="">No accounts yet</option>}
          {usable(accountId).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        {kind === "transfer" && (
          <Select id="tx-to" label="To account" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            <option value="">Choose</option>
            {usable(toAccountId)
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </Select>
        )}
      </div>

      {kind !== "transfer" && (
        <Select id="tx-category" label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Not sorted</option>
          {tree.map(({ parent, children }) => (
            <optgroup key={parent.id} label={parent.name}>
              <option value={parent.id}>{parent.name}</option>
              {children
                .filter((c) => !c.archivedOn || c.id === categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {parent.name} › {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
      )}

      {kind !== "transfer" && (
        <>
          <Field
            id="tx-payee"
            label={kind === "income" ? "Received from" : "Paid to"}
            placeholder={kind === "income" ? "For example Jemimah" : "For example a shop or a person"}
            list="tx-payees"
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
          />
          <datalist id="tx-payees">
            {payees.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </>
      )}

      <Field id="tx-tags" label="Tags" hint="Optional, separated by commas, for example trip, office." value={tags} onChange={(e) => setTags(e.target.value)} />
      <TextArea id="tx-note" label="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormMessage text={error} />

      {transaction && (
        <div className="flex flex-col gap-2">
          <Button variant="ghost" className="self-start" onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? "Hide changes" : "Show every change"}
          </Button>
          {showHistory && (
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {(history.data ?? []).map((e, i) => (
                <li key={i} className="rounded-lg bg-bg px-3 py-2">
                  <b>{ACTION_WORD[e.action]}</b>
                  <span className="text-muted">
                    {" "}
                    {new Date(e.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {e.source !== "app" && ` · by the ${e.source}`}
                  </span>
                  {changes(e, setup, format) && <span className="block text-muted">{changes(e, setup, format)}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}
