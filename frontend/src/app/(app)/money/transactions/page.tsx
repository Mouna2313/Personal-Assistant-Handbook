"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Chips, Empty, Field, Select, Stat } from "@/components/ui";
import {
  categoryTree,
  KINDS,
  moneyFormatter,
  sum,
  useDeletedTransactions,
  useFinance,
  useRestoreTransaction,
  useTransactions,
  type Transaction,
  type TransactionKind,
} from "@/features/finance/api";
import { exportHref, RangePicker, RangeSummary, useDateRange } from "@/features/finance/range-picker";
import { TransactionList } from "@/features/finance/transaction-list";
import { TransactionSheet } from "@/features/finance/transaction-sheet";
import { formatDay } from "@/lib/dates";

export default function TransactionsPage() {
  const { data: setup } = useFinance();
  const startDay = setup?.settings.monthStartDay ?? 1;

  const dates = useDateRange(startDay);
  const { apply } = dates;
  const [kind, setKind] = useState<TransactionKind | null>(null);
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<Transaction | "new" | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);

  // Links from the overview open this screen already filtered, as ?account=… or ?category=…&from=…&to=….
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("account")) setAccountId(p.get("account")!);
    if (p.get("category")) setCategoryId(p.get("category")!);
    if (p.get("from") && p.get("to")) apply(p.get("from")!, p.get("to")!);
    // Only once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The search runs a moment after typing stops, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const period = dates.range;
  const label = period.label;
  const filters = { kind: kind ?? undefined, accountId: accountId || undefined, categoryId: categoryId || undefined, q: q || undefined };
  const { data: items = [], isPending } = useTransactions({
    from: period.mode === "all" ? undefined : period.from,
    to: period.mode === "all" ? undefined : period.to,
    kind: kind ?? undefined,
    accountId: accountId || undefined,
    categoryId: categoryId || undefined,
    q: q || undefined,
  });
  const { data: deleted = [] } = useDeletedTransactions();
  const restore = useRestoreTransaction();

  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);
  const payees = useMemo(() => [...new Set(items.map((t) => t.payee).filter(Boolean))], [items]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const spent = sum(items.filter((t) => t.kind === "expense").map((t) => t.amount));
  const received = sum(items.filter((t) => t.kind === "income").map((t) => t.amount));
  const filtered = !!(filters.kind || filters.accountId || filters.categoryId || filters.q);
  const clear = () => {
    setKind(null);
    setAccountId("");
    setCategoryId("");
    setSearch("");
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
          <Icon name="left" className="size-[18px]" />
          Money
        </Link>
      </div>

      <Button variant="primary" block onClick={() => setSheet("new")}>
        <Icon name="plus" className="size-[18px]" />
        Add a transaction
      </Button>

      <RangePicker state={dates} />

      <Card title="Find" icon="search">
        <Field id="tx-search" label="Search" placeholder="Who, a note or a tag" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Chips label="Kind" options={KINDS} value={kind} onToggle={(v) => setKind(kind === v ? null : v)} />
        <div className="flex gap-3">
          <Select id="tx-filter-account" label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">All accounts</option>
            {setup.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.archivedOn ? " (archived)" : ""}
              </option>
            ))}
          </Select>
          <Select id="tx-filter-category" label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {(["expense", "income"] as const).map((k) =>
              categoryTree(setup.categories, k, true).map(({ parent, children }) => (
                <optgroup key={parent.id} label={`${parent.name} (${k === "expense" ? "spent" : "received"})`}>
                  <option value={parent.id}>{parent.name}, all</option>
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {parent.name} › {c.name}
                    </option>
                  ))}
                </optgroup>
              )),
            )}
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          {period.mode !== "all" && (
            <Button variant="ghost" onClick={() => dates.setMode("all")}>
              Search all time
            </Button>
          )}
          {filtered && (
            <Button variant="ghost" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={items.length} label="Transactions" />
        <Stat value={format(spent)} label="Spent" />
        <Stat value={format(received)} label="Received" />
      </div>
      {!filtered && <RangeSummary range={period} summary={{ income: received, expense: spent, byDay: items }} startDay={startDay} format={format} />}
      <a href={exportHref(period, filters)} download className="flex items-center justify-center gap-2 text-[14px] font-semibold text-accent">
        <Icon name="down" className="size-[18px]" />
        Download {filtered ? "these transactions" : period.mode === "all" ? "everything" : period.label} to Excel
      </a>

      <Card title={label} icon="swap">
        {isPending ? <Empty>Loading…</Empty> : <TransactionList items={items} setup={setup} format={format} onOpen={setSheet} empty={filtered ? "Nothing matches these filters." : period.mode === "month" ? "No transactions in this month yet." : "No transactions in these dates."} />}
      </Card>

      {deleted.length > 0 && (
        <Card title="Deleted" icon="trash" aside={<button type="button" className="cursor-pointer font-semibold text-accent" onClick={() => setShowDeleted(!showDeleted)}>{showDeleted ? "Hide" : `Show ${deleted.length}`}</button>}>
          {showDeleted ? (
            <ul className="flex flex-col">
              {deleted.map((t) => (
                <li key={t.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.payee || KINDS.find((k) => k.value === t.kind)?.label}</span>
                    <span className="block text-[13px] text-muted">
                      {format(t.amount)} on {formatDay(t.date, { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </span>
                  <Button onClick={() => restore.mutate(t.id)}>
                    <Icon name="undo" className="size-[18px]" />
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">Deleted transactions are kept, so you can bring one back.</p>
          )}
        </Card>
      )}

      {sheet && (
        <TransactionSheet
          setup={setup}
          transaction={sheet === "new" ? null : sheet}
          initial={sheet === "new" ? { accountId: accountId || undefined, kind: kind ?? undefined } : undefined}
          payees={payees}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}
