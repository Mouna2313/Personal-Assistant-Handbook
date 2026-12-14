"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Empty, Field, FormMessage, Select, Tabs, Tile } from "@/components/ui";
import {
  categoryTree,
  moneyFormatter,
  moneyIcon,
  periodOf,
  useFinance,
  useRestoreAccount,
  useRestoreCategory,
  useSaveSettings,
  type Account,
  type AccountType,
  type Category,
  type CategoryKind,
} from "@/features/finance/api";
import { AccountSheet, AccountTypeSheet, BudgetSheet, CategorySheet } from "@/features/finance/setup-sheets";
import { today } from "@/lib/dates";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "JPY"];
const LOCALES = [
  { value: "en-IN", label: "India: 1,50,000.00" },
  { value: "en-US", label: "US: 150,000.00" },
  { value: "en-GB", label: "UK: 150,000.00" },
  { value: "de-DE", label: "Germany: 150.000,00" },
  { value: "fr-FR", label: "France: 150 000,00" },
];

type SheetState =
  | { kind: "type"; type: AccountType | null }
  | { kind: "account"; account: Account | null }
  | { kind: "category"; category: Category | null; categoryKind: CategoryKind; parentId?: string | null }
  | { kind: "budget"; categoryId: string | null | undefined }
  | null;

function Row({ lead, title, sub, aside, onClick }: { lead: React.ReactNode; title: string; sub?: string; aside?: React.ReactNode; onClick: () => void }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          {sub && <span className="block truncate text-[13px] text-muted">{sub}</span>}
        </span>
        {aside}
        <Icon name="edit" className="size-[18px] flex-none text-muted" />
      </button>
    </li>
  );
}

/** Currency, number style and month start, saved together. */
function SettingsCard() {
  const { data: setup } = useFinance();
  const save = useSaveSettings();
  const [currency, setCurrency] = useState("INR");
  const [customCurrency, setCustomCurrency] = useState("");
  const [locale, setLocale] = useState("en-IN");
  const [startDay, setStartDay] = useState(1);
  const [message, setMessage] = useState({ text: "", ok: false });

  useEffect(() => {
    if (!setup) return;
    const known = CURRENCIES.includes(setup.settings.currency);
    setCurrency(known ? setup.settings.currency : "other");
    setCustomCurrency(known ? "" : setup.settings.currency);
    setLocale(setup.settings.locale);
    setStartDay(setup.settings.monthStartDay);
  }, [setup]);

  const code = currency === "other" ? customCurrency.trim().toUpperCase() : currency;
  const preview = useMemo(() => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency: code }).format(150000);
    } catch {
      return "";
    }
  }, [locale, code]);

  const submit = () => {
    if (!preview) return setMessage({ text: "Use a three-letter currency code, such as INR or USD.", ok: false });
    save.mutate({ currency: code, locale, monthStartDay: startDay }, { onSuccess: () => setMessage({ text: "Saved.", ok: true }), onError: (e) => setMessage({ text: e.message, ok: false }) });
  };

  return (
    <Card title="Currency and month" icon="gear">
      <div className="flex gap-3">
        <Select id="set-currency" label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="other">Another</option>
        </Select>
        {currency === "other" && <Field id="set-currency-code" label="Code" placeholder="For example LKR" maxLength={3} value={customCurrency} onChange={(e) => setCustomCurrency(e.target.value)} />}
      </div>
      <Select id="set-locale" label="Number style" value={locale} onChange={(e) => setLocale(e.target.value)}>
        {LOCALES.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
        {!LOCALES.some((l) => l.value === locale) && <option value={locale}>{locale}</option>}
      </Select>
      <Select id="set-start" label="A month starts on" value={String(startDay)} onChange={(e) => setStartDay(Number(e.target.value))}>
        <option value={0}>my salary day: the last working day of the month</option>
        {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {d === 1 ? "the 1st (calendar months)" : `day ${d}, for example payday`}
          </option>
        ))}
      </Select>
      {startDay === 0 && <p className="text-[13px] text-muted">Salary on the last weekday of the month: on the Friday before when the month ends on a Saturday or Sunday. Each month runs from one payday to the day before the next, and is named after the month the salary is for. This month is {periodOf(today(), 0).label}.</p>}
      {preview && <p className="text-[13px] text-muted">Amounts will look like {preview}.</p>}
      <FormMessage text={message.text} ok={message.ok} />
      <Button variant="primary" onClick={submit} disabled={save.isPending}>
        Save
      </Button>
    </Card>
  );
}

export default function MoneySetupPage() {
  const { data: setup } = useFinance();
  const restoreAccount = useRestoreAccount();
  const restoreCategory = useRestoreCategory();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [categoryKind, setCategoryKind] = useState<CategoryKind>("expense");
  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const typeOf = (a: Account) => setup.accountTypes.find((t) => t.id === a.typeId);
  const active = setup.accounts.filter((a) => !a.archivedOn);
  const archivedAccounts = setup.accounts.filter((a) => a.archivedOn);
  const tree = categoryTree(setup.categories, categoryKind);
  const archivedCategories = setup.categories.filter((c) => c.kind === categoryKind && c.archivedOn && !(c.parentId && setup.categories.find((p) => p.id === c.parentId)?.archivedOn));
  const close = () => setSheet(null);

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <Card title="Accounts" icon="wallet" aside="Tap one to change it">
        {active.length === 0 ? (
          <Empty>No accounts yet. Add each place your money is, such as a bank account, cash or a wallet app.</Empty>
        ) : (
          <ul className="flex flex-col">
            {active.map((a) => (
              <Row
                key={a.id}
                lead={<Tile icon={moneyIcon(typeOf(a)?.icon ?? "wallet")} seed={a.name} color={a.color || undefined} />}
                title={a.name}
                sub={`${typeOf(a)?.name ?? ""} · opened with ${format(a.openingBalance)}`}
                aside={<span className="flex-none font-semibold tabular-nums">{format(a.balance)}</span>}
                onClick={() => setSheet({ kind: "account", account: a })}
              />
            ))}
          </ul>
        )}
        <Button block onClick={() => setSheet({ kind: "account", account: null })} disabled={!setup.accountTypes.length}>
          <Icon name="plus" className="size-[18px]" />
          Add an account
        </Button>
        {archivedAccounts.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted">Archived</span>
            {archivedAccounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-[14px]">
                <span className="text-muted">
                  {a.name} · {format(a.balance)}
                </span>
                <Button variant="ghost" onClick={() => restoreAccount.mutate(a.id)}>
                  Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Account types" icon="bank" aside="Bank, cash, wallet, reserve…">
        <ul className="flex flex-col">
          {setup.accountTypes.map((t) => (
            <Row
              key={t.id}
              lead={<Tile icon={moneyIcon(t.icon)} seed={t.name} />}
              title={t.name}
              sub={`${setup.accounts.filter((a) => a.typeId === t.id && !a.archivedOn).length} accounts · ${t.available ? "counts as available" : "kept aside, not counted as available"}`}
              onClick={() => setSheet({ kind: "type", type: t })}
            />
          ))}
        </ul>
        <Button block onClick={() => setSheet({ kind: "type", type: null })}>
          <Icon name="plus" className="size-[18px]" />
          Add an account type
        </Button>
      </Card>

      <Card title="Categories" icon="tag">
        <Tabs
          label="Kind of category"
          options={[
            { value: "expense", label: "Spending" },
            { value: "income", label: "Income" },
          ]}
          value={categoryKind}
          onChange={setCategoryKind}
        />
        {tree.length === 0 ? (
          <Empty>No categories yet.</Empty>
        ) : (
          <ul className="flex flex-col">
            {tree.map(({ parent, children }) => (
              <li key={parent.id} className="border-t border-line py-1 first:border-t-0">
                <ul>
                  <Row lead={<Tile icon={moneyIcon(parent.icon)} seed={parent.name} color={parent.color || undefined} />} title={parent.name} sub={children.length ? children.map((c) => c.name).join(", ") : undefined} onClick={() => setSheet({ kind: "category", category: parent, categoryKind })} />
                </ul>
                <ul className="ml-[52px]">
                  {children.map((c) => (
                    <Row key={c.id} lead={<span />} title={c.name} onClick={() => setSheet({ kind: "category", category: c, categoryKind })} />
                  ))}
                </ul>
                <button type="button" onClick={() => setSheet({ kind: "category", category: null, categoryKind, parentId: parent.id })} className="ml-[52px] cursor-pointer py-1.5 text-[13px] font-semibold text-accent">
                  + Subcategory
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setSheet({ kind: "category", category: null, categoryKind })}>
          <Icon name="plus" className="size-[18px]" />
          Add a {categoryKind === "expense" ? "spending" : "income"} category
        </Button>
        {archivedCategories.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted">Archived</span>
            {archivedCategories.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-[14px]">
                <span className="text-muted">{c.name}</span>
                <Button variant="ghost" onClick={() => restoreCategory.mutate(c.id)}>
                  Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Monthly budgets" icon="target">
        {setup.budgets.length === 0 ? (
          <Empty>No budgets yet. Set a limit for all spending, or for one category.</Empty>
        ) : (
          <ul className="flex flex-col">
            {[...setup.budgets]
              .sort((a, b) => (a.categoryId === null ? -1 : b.categoryId === null ? 1 : 0))
              .map((b) => {
                const c = setup.categories.find((x) => x.id === b.categoryId);
                return (
                  <Row
                    key={b.categoryId ?? "overall"}
                    lead={<Tile icon={b.categoryId ? moneyIcon(c?.icon ?? "tag") : "target"} seed={c?.name ?? "overall"} color={c?.color || undefined} />}
                    title={b.categoryId ? (c?.name ?? "Removed category") : "All spending"}
                    sub={`${format(b.amount)} a month`}
                    onClick={() => setSheet({ kind: "budget", categoryId: b.categoryId })}
                  />
                );
              })}
          </ul>
        )}
        <Button block onClick={() => setSheet({ kind: "budget", categoryId: undefined })}>
          <Icon name="plus" className="size-[18px]" />
          Add a budget
        </Button>
      </Card>

      <SettingsCard />

      {sheet?.kind === "type" && <AccountTypeSheet type={sheet.type} onClose={close} />}
      {sheet?.kind === "account" && <AccountSheet setup={setup} account={sheet.account} onClose={close} />}
      {sheet?.kind === "category" && <CategorySheet setup={setup} category={sheet.category} kind={sheet.categoryKind} parentId={sheet.parentId} onClose={close} />}
      {sheet?.kind === "budget" && <BudgetSheet setup={setup} categoryId={sheet.categoryId} onClose={close} />}
    </>
  );
}
