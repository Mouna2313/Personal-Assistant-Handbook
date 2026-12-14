"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Chips, Field, FormMessage, Group, Select, Tabs, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, today } from "@/lib/dates";
import {
  categoryLabel,
  categoryTree,
  debtEntryLabel,
  KINDS,
  moneyFormatter,
  parseAmount,
  parseBankMessage,
  useDebts,
  usePayees,
  useHistory,
  useRemoveTransaction,
  useSaveTransaction,
  type FinanceSetup,
  type HistoryEvent,
  type FormKind,
  type Transaction,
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

type Props = {
  setup: FinanceSetup;
  transaction: Transaction | null;
  /** Starting values for a new one, such as the account being looked at. */
  initial?: Partial<Transaction>;
  payees: string[];
  onClose: () => void;
};

/**
 * Adds a transaction, or changes or deletes one. One that belongs to a debt is changed from Debts instead,
 * and a balance check can only be deleted.
 */
export function TransactionSheet(props: Props) {
  return props.transaction?.debtId || props.transaction?.kind === "adjustment" ? <LinkedEntrySheet {...props} transaction={props.transaction} /> : <EditTransactionSheet {...props} />;
}

/** A transaction recorded against a debt, or by a balance check: shown here and deleted here, but not changed here. */
function LinkedEntrySheet({ setup, transaction, onClose }: Props & { transaction: Transaction }) {
  const { data: debts = [] } = useDebts();
  const remove = useRemoveTransaction();
  const format = moneyFormatter(setup.settings);
  const debt = debts.find((d) => d.id === transaction.debtId);
  const isCheck = transaction.kind === "adjustment";
  return (
    <Sheet
      title={isCheck ? `Balance check: ${transaction.direction === "in" ? "added" : "taken off"}` : debtEntryLabel(debt, transaction)}
      onClose={onClose}
      footer={
        <>
          <Button
            className="mr-auto"
            onClick={() => {
              remove.mutate(transaction.id);
              onClose();
            }}
          >
            Delete
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <p className="font-display text-[30px] font-bold tabular-nums">{format(transaction.amount)}</p>
      <p className="text-[14px] text-muted">
        {formatDay(transaction.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {setup.accounts.find((a) => a.id === transaction.accountId)?.name}
        {transaction.categoryId && ` · ${categoryLabel(setup.categories, transaction.categoryId)}`}
      </p>
      {transaction.note && <p className="text-[14px]">{transaction.note}</p>}
      {isCheck ? (
        <p className="text-[13px] text-muted">A balance check corrected the account to match what it really held. It is not counted as income or spending. Delete it to undo the correction.</p>
      ) : (
        <p className="text-[13px] text-muted">
          This is part of <b className="text-ink">{debt?.name ?? "a debt"}</b>. To record it differently, delete it and add it again from{" "}
          <Link href="/money/debts" className="font-semibold text-accent">
            Debts
          </Link>
          .
        </p>
      )}
    </Sheet>
  );
}

function EditTransactionSheet({
  setup,
  transaction,
  initial,
  payees,
  onClose,
}: Props) {
  const save = useSaveTransaction();
  const remove = useRemoveTransaction();
  const format = moneyFormatter(setup.settings);
  const start = transaction ?? initial ?? {};

  const usable = (id: string | null | undefined) => setup.accounts.filter((a) => !a.archivedOn || a.id === id);
  const firstAccount = usable(start.accountId)[0]?.id ?? "";

  const [kind, setKind] = useState<FormKind>(start.kind === "income" || start.kind === "transfer" ? start.kind : "expense");
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : "");
  const [date, setDate] = useState(start.date ?? today());
  const [accountId, setAccountId] = useState(start.accountId ?? firstAccount);
  const [toAccountId, setToAccountId] = useState(start.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(start.categoryId ?? "");
  const [payee, setPayee] = useState(start.payee ?? "");
  const [tags, setTags] = useState((start.tags ?? []).join(", "));
  const [note, setNote] = useState(start.note ?? "");
  const [error, setError] = useState("");
  // Only when adding: part of the spending was for someone else, or the money received is someone paying back.
  const [split, setSplit] = useState(false);
  const [splitName, setSplitName] = useState("");
  const [splitAmount, setSplitAmount] = useState("");
  const [repaysDebtId, setRepaysDebtId] = useState("");
  const [pasting, setPasting] = useState(false);
  const [message, setMessage] = useState("");
  const [touchedCategory, setTouchedCategory] = useState(!!transaction);
  const { data: known = [] } = usePayees();
  const { data: debts = [] } = useDebts();
  const owedToYou = debts.filter((d) => d.direction === "owed" && !d.closedOn);
  const quick = known.filter((p) => p.kind === kind).slice(0, 8);
  const allPayees = [...new Set([...known.map((p) => p.payee), ...payees])];
  const [showHistory, setShowHistory] = useState(false);
  const history = useHistory(showHistory && transaction ? transaction.id : null);

  const tree = kind === "transfer" ? [] : categoryTree(setup.categories, kind, true).filter(({ parent }) => !parent.archivedOn || parent.id === categoryId || start.categoryId === parent.id);

  function changeKind(next: FormKind) {
    setKind(next);
    // A category belongs to one kind, so it is cleared when the kind changes.
    if (setup.categories.find((c) => c.id === categoryId)?.kind !== next) setCategoryId("");
  }

  /** Fills in what was used last time for this payee, unless the person has already chosen. */
  function remember(name: string, withAmount = false) {
    const typed = name.trim().toLowerCase();
    if (!typed) return;
    // "rapido rides" from a bank message is the "Rapido" already known: the longest known name it starts with.
    const p =
      known.find((k) => k.payee.toLowerCase() === typed) ??
      known
        .filter((k) => typed.startsWith(k.payee.toLowerCase() + " ") || typed.startsWith(k.payee.toLowerCase() + "."))
        .sort((x, y) => y.payee.length - x.payee.length)[0];
    if (!p) return;
    if (p.payee.toLowerCase() !== typed) setPayee(p.payee);
    if (p.kind === "expense" || p.kind === "income") changeKind(p.kind);
    if (!touchedCategory && p.categoryId) setCategoryId(p.categoryId);
    if (!transaction && setup.accounts.some((a) => a.id === p.accountId && !a.archivedOn)) setAccountId(p.accountId);
    if (withAmount && p.amounts[0]) setAmount(String(p.amounts[0]));
  }

  function readMessage() {
    const found = parseBankMessage(message);
    if (!found.amount) return setError("No amount found in that message. Check it and try again, or fill in the form.");
    setError("");
    setAmount(String(found.amount));
    if (found.kind) changeKind(found.kind);
    if (found.date && found.date <= today()) setDate(found.date);
    if (found.payee) {
      setPayee(found.payee);
      remember(found.payee);
    }
    setPasting(false);
  }

  function submit() {
    const value = parseAmount(amount);
    if (value === null) return setError("Enter how much, for example 150 or 1,250.50.");
    const share = split && kind === "expense" ? parseAmount(splitAmount) : null;
    if (split && kind === "expense") {
      if (!splitName.trim()) return setError("Enter who the other part was for.");
      if (share === null || share > value) return setError("Their share must be an amount no more than the whole.");
    }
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
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        ...(share !== null ? { splitName: splitName.trim(), splitAmount: share } : {}),
        ...(!transaction && kind === "income" && repaysDebtId ? { repaysDebtId } : {}),
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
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

      {!transaction && kind !== "transfer" && quick.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted">Often</span>
          <div className="flex flex-wrap gap-1.5">
            {quick.map((p) => (
              <button
                key={p.payee}
                type="button"
                onClick={() => {
                  setPayee(p.payee);
                  remember(p.payee, true);
                }}
                className="cursor-pointer rounded-full border border-line bg-bg px-3 py-1.5 text-[13px] font-semibold"
              >
                {p.payee}
                {p.amounts[0] ? <span className="font-normal text-muted"> {format(p.amounts[0])}</span> : null}
              </button>
            ))}
          </div>
        </div>
      )}

      {!transaction &&
        (pasting ? (
          <div className="flex flex-col gap-2">
            <TextArea id="tx-message" label="Paste a bank or UPI message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
            <div className="flex gap-2">
              <Button onClick={readMessage}>Fill in from it</Button>
              <Button variant="ghost" onClick={() => setPasting(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setPasting(true)} className="cursor-pointer self-start text-[13px] font-semibold text-accent">
            Paste a bank or UPI message
          </button>
        ))}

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

      {!transaction && kind === "income" && owedToYou.length > 0 && (
        <Select id="tx-repays" label="Is someone paying you back?" value={repaysDebtId} onChange={(e) => setRepaysDebtId(e.target.value)}>
          <option value="">No, it is income</option>
          {owedToYou.map((d) => (
            <option key={d.id} value={d.id}>
              Yes, {d.name} ({format(d.outstanding)} left)
            </option>
          ))}
        </Select>
      )}

      {kind !== "transfer" && !(kind === "income" && repaysDebtId) && (
        <Select
          id="tx-category"
          label="Category"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setTouchedCategory(true);
          }}
        >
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
            onBlur={(e) => remember(e.target.value)}
          />
          <datalist id="tx-payees">
            {allPayees.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </>
      )}

      {!transaction && kind === "expense" && (
        <Group label="Shared">
          <Chips
            label="Part of this was for someone else"
            options={[
              { value: "no", label: "All mine" },
              { value: "yes", label: "Part was for someone else" },
            ]}
            value={split ? "yes" : "no"}
            onToggle={(v) => setSplit(v === "yes")}
          />
          {split && (
            <>
              <div className="flex gap-3">
                <Field id="tx-split-name" label="Who" list="tx-owed" placeholder="For example Jemimah" value={splitName} onChange={(e) => setSplitName(e.target.value)} />
                <Field id="tx-split-amount" label={`Their share (${setup.settings.currency})`} inputMode="decimal" value={splitAmount} onChange={(e) => setSplitAmount(e.target.value)} />
              </div>
              <datalist id="tx-owed">
                {owedToYou.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
              <p className="text-[13px] text-muted">Only your part counts as spending. Their share is added to what they owe you under Debts, and comes off when they pay you back.</p>
            </>
          )}
        </Group>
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
