"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Chips, Field, FormMessage, Group, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import {
  MONEY_ICONS,
  moneyIcon,
  parseAmount,
  useRemoveAccount,
  useRemoveAccountType,
  useRemoveCategory,
  useSaveAccount,
  useSaveAccountType,
  useSaveCategory,
  useSetBudget,
  type Account,
  type AccountType,
  type Category,
  type CategoryKind,
  type FinanceSetup,
} from "./api";

/** A colour for an account or category. Empty means one picked from its name. */
const COLORS = ["", "#A8215F", "#C2410C", "#B45309", "#15803D", "#0F766E", "#1D4ED8", "#6D28D9", "#475569"];

function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return (
    <Group label="Picture">
      <div role="radiogroup" aria-label="Picture" className="flex flex-wrap gap-1.5">
        {MONEY_ICONS.map((name) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value === name}
            aria-label={name}
            onClick={() => onChange(name)}
            className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border ${value === name ? "border-accent bg-accent text-on-accent" : "border-line bg-bg text-ink"}`}
          >
            <Icon name={moneyIcon(name)} className="size-5" />
          </button>
        ))}
      </div>
    </Group>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <Group label="Colour">
      <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
        {COLORS.map((c) => (
          <button
            key={c || "auto"}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={c || "Automatic"}
            onClick={() => onChange(c)}
            className={`size-9 cursor-pointer rounded-full border-2 ${value === c ? "border-ink" : "border-transparent"}`}
            style={{ background: c || "conic-gradient(#A8215F,#1D4ED8,#15803D,#B45309,#A8215F)" }}
          />
        ))}
      </div>
    </Group>
  );
}

function Footer({ onRemove, removeLabel = "Remove", onClose, onSave, busy }: { onRemove?: () => void; removeLabel?: string; onClose: () => void; onSave: () => void; busy: boolean }) {
  return (
    <>
      {onRemove && (
        <Button className="mr-auto" onClick={onRemove}>
          {removeLabel}
        </Button>
      )}
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="primary" disabled={busy} onClick={onSave}>
        Save
      </Button>
    </>
  );
}

/** Adds or changes a kind of account, such as Bank or Reserve. */
export function AccountTypeSheet({ type, onClose }: { type: AccountType | null; onClose: () => void }) {
  const save = useSaveAccountType();
  const remove = useRemoveAccountType();
  const [name, setName] = useState(type?.name ?? "");
  const [icon, setIcon] = useState(type?.icon ?? "wallet");
  const [available, setAvailable] = useState(type?.available ?? true);
  const [error, setError] = useState("");

  const submit = () => {
    if (!name.trim()) return setError("Give it a name, for example Credit card or Savings.");
    save.mutate({ id: type?.id, name: name.trim(), icon, available }, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  return (
    <Sheet
      title={type ? "Change account type" : "Add an account type"}
      onClose={onClose}
      footer={<Footer onClose={onClose} onSave={submit} busy={save.isPending} onRemove={type ? () => remove.mutate(type.id, { onSuccess: onClose, onError: (e) => setError(e.message) }) : undefined} />}
    >
      <Field id="type-name" label="Name" placeholder="For example Bank, Cash, Wallet or Reserve" value={name} onChange={(e) => setName(e.target.value)} />
      <Group label="Counts as money available to spend">
        <Chips
          label="Counts as available"
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No, keep it aside" },
          ]}
          value={available ? "yes" : "no"}
          onToggle={(v) => setAvailable(v === "yes")}
        />
      </Group>
      <IconPicker value={icon} onChange={setIcon} />
      <FormMessage text={error} />
    </Sheet>
  );
}

/** Adds or changes an account, such as a bank account or the cash in a purse. */
export function AccountSheet({ setup, account, onClose }: { setup: FinanceSetup; account: Account | null; onClose: () => void }) {
  const save = useSaveAccount();
  const remove = useRemoveAccount();
  const [name, setName] = useState(account?.name ?? "");
  const [typeId, setTypeId] = useState(account?.typeId ?? setup.accountTypes[0]?.id ?? "");
  const [opening, setOpening] = useState(account ? String(account.openingBalance) : "");
  const [color, setColor] = useState(account?.color ?? "");
  const [error, setError] = useState("");

  const submit = () => {
    if (!name.trim()) return setError("Give the account a name, for example HDFC savings.");
    if (!typeId) return setError("Add an account type first.");
    const text = opening.replace(/[,\s]/g, "");
    const value = text === "" ? 0 : Number(text);
    if (!Number.isFinite(value)) return setError("Enter the opening balance as a number. Use a minus sign for money owed.");
    save.mutate({ id: account?.id, name: name.trim(), typeId, openingBalance: Math.round(value * 100) / 100, color }, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  return (
    <Sheet
      title={account ? "Change account" : "Add an account"}
      onClose={onClose}
      footer={
        <Footer
          onClose={onClose}
          onSave={submit}
          busy={save.isPending}
          removeLabel="Remove"
          onRemove={account && !account.archivedOn ? () => remove.mutate(account.id, { onSuccess: onClose }) : undefined}
        />
      }
    >
      <Field id="acc-name" label="Name" placeholder="For example HDFC savings or Purse" value={name} onChange={(e) => setName(e.target.value)} />
      <Select id="acc-type" label="Type" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
        {setup.accountTypes.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      <Field
        id="acc-opening"
        label={`Opening balance (${setup.settings.currency})`}
        hint="What it held before the first transaction you log here. A minus sign means money owed, such as a credit card."
        inputMode="decimal"
        value={opening}
        onChange={(e) => setOpening(e.target.value)}
      />
      <ColorPicker value={color} onChange={setColor} />
      {account && !account.archivedOn && <p className="text-[13px] text-muted">Removing an account with transactions keeps it, archived, so past months stay correct.</p>}
      <FormMessage text={error} />
    </Sheet>
  );
}

/** Adds or changes a category or subcategory. */
export function CategorySheet({ setup, category, kind, parentId: startParent, onClose }: { setup: FinanceSetup; category: Category | null; kind: CategoryKind; parentId?: string | null; onClose: () => void }) {
  const save = useSaveCategory();
  const remove = useRemoveCategory();
  const [name, setName] = useState(category?.name ?? "");
  const [parentId, setParentId] = useState(category?.parentId ?? startParent ?? "");
  const [icon, setIcon] = useState(category?.icon ?? setup.categories.find((c) => c.id === startParent)?.icon ?? "tag");
  const [color, setColor] = useState(category?.color ?? "");
  const [error, setError] = useState("");

  const hasChildren = !!category && setup.categories.some((c) => c.parentId === category.id);
  const parents = setup.categories.filter((c) => c.kind === kind && !c.parentId && !c.archivedOn && c.id !== category?.id);

  const submit = () => {
    if (!name.trim()) return setError("Give the category a name.");
    save.mutate({ id: category?.id, kind, name: name.trim(), parentId: parentId || null, icon, color }, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  return (
    <Sheet
      title={category ? "Change category" : parentId ? "Add a subcategory" : "Add a category"}
      onClose={onClose}
      footer={<Footer onClose={onClose} onSave={submit} busy={save.isPending} onRemove={category && !category.archivedOn ? () => remove.mutate(category.id, { onSuccess: onClose }) : undefined} />}
    >
      <Field id="cat-name" label="Name" placeholder={kind === "expense" ? "For example Groceries" : "For example Freelance"} value={name} onChange={(e) => setName(e.target.value)} />
      {!hasChildren && (
        <Select id="cat-parent" label="Sits under" value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Nothing: it is a main category</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      <IconPicker value={icon} onChange={setIcon} />
      <ColorPicker value={color} onChange={setColor} />
      {category && !category.archivedOn && <p className="text-[13px] text-muted">Removing a category that transactions use keeps it, archived, with its subcategories, so past months keep their labels.</p>}
      <FormMessage text={error} />
    </Sheet>
  );
}

/** Sets or clears a monthly limit, overall (categoryId null) or for one spending category. */
export function BudgetSheet({ setup, categoryId, onClose }: { setup: FinanceSetup; categoryId: string | null | undefined; onClose: () => void }) {
  const set = useSetBudget();
  const existing = categoryId === undefined ? undefined : setup.budgets.find((b) => b.categoryId === categoryId);
  const [category, setCategory] = useState<string>(categoryId === undefined ? "" : (categoryId ?? "overall"));
  const [amount, setAmount] = useState(existing ? String(existing.amount) : "");
  const [error, setError] = useState("");
  const options = setup.categories.filter((c) => c.kind === "expense" && !c.parentId && !c.archivedOn);

  const submit = () => {
    const value = parseAmount(amount);
    if (!category) return setError("Choose what the budget is for.");
    if (value === null) return setError("Enter the monthly limit, for example 5,000.");
    set.mutate({ categoryId: category === "overall" ? null : category, amount: value }, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  return (
    <Sheet
      title={existing ? "Change budget" : "Add a budget"}
      onClose={onClose}
      footer={<Footer onClose={onClose} onSave={submit} busy={set.isPending} onRemove={existing ? () => set.mutate({ categoryId: existing.categoryId, amount: null }, { onSuccess: onClose }) : undefined} />}
    >
      <Select id="budget-for" label="For" value={category} onChange={(e) => setCategory(e.target.value)} disabled={categoryId !== undefined}>
        <option value="">Choose</option>
        <option value="overall">All spending</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}, with its subcategories
          </option>
        ))}
      </Select>
      <Field id="budget-amount" label={`Monthly limit (${setup.settings.currency})`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <FormMessage text={error} />
    </Sheet>
  );
}
