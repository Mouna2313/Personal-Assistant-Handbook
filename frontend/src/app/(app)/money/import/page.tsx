"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Chips, FormMessage, Group, Select } from "@/components/ui";
import { moneyFormatter, parseDate, parseSignedAmount, readSpreadsheet, sum, useFinance, useImportRows, type ImportResult, type ImportRow, type SpreadsheetRead } from "@/features/finance/api";
import { formatDay, toDay, today } from "@/lib/dates";

/** The parts of a row that can come from a column. */
const FIELDS = [
  { key: "date", label: "Date", guess: /date|day|when/i },
  { key: "amount", label: "Amount", guess: /^(amount|amt|value|rs|₹|inr)|amount/i },
  { key: "out", label: "Money out (when out and in are separate columns)", guess: /withdraw|debit|\bdr\b|spent|paid out|money out/i },
  { key: "in", label: "Money in (when out and in are separate columns)", guess: /deposit|credit|\bcr\b|received|money in/i },
  { key: "kind", label: "Spent or received (a type column)", guess: /^(type|kind|txn type|in\/out|transaction type)$/i },
  { key: "payee", label: "Paid to or from", guess: /payee|description|narration|particular|details|merchant|item|name|to\/from/i },
  { key: "category", label: "Category", guess: /categor/i },
  { key: "account", label: "Account", guess: /account|bank|wallet|paid from|mode/i },
  { key: "note", label: "Note", guess: /note|remark|comment|memo/i },
] as const;

type FieldKey = (typeof FIELDS)[number]["key"];
type Mapping = Record<FieldKey, number>;

/** An Excel day number, such as 46005, as a date. Excel counts from 30 December 1899. */
function excelSerial(text: string) {
  const n = Number(text);
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  return toDay(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000 + new Date().getTimezoneOffset() * 60000));
}

/** Guesses which column holds what from the headings, using each column once. */
function guessMapping(headers: string[]): Mapping {
  const used = new Set<number>();
  const map = {} as Mapping;
  for (const f of FIELDS) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && f.guess.test(h.trim()));
    map[f.key] = i;
    if (i >= 0) used.add(i);
  }
  // With an amount column, "Debit"/"Credit" style columns are more likely a type than separate amounts.
  return map;
}

type Parsed = { row: ImportRow; line: number } | { error: string; line: number; skip?: boolean };

function parseRows(rows: string[][], map: Mapping, plainIs: "expense" | "income", fallbackAccount: boolean): Parsed[] {
  const cell = (r: string[], k: FieldKey) => (map[k] >= 0 ? (r[map[k]] ?? "").trim() : "");
  return rows.map((r, i) => {
    const line = i + 2;
    const dateText = cell(r, "date");
    const date = excelSerial(dateText) ?? parseDate(dateText);
    if (!date) return { line, error: dateText ? `"${dateText}" is not a date` : "No date", skip: !r.some(Boolean) || !dateText };
    if (date > today()) return { line, error: "The date is in the future" };

    let kind: "expense" | "income" = plainIs;
    let amount: number | null = null;
    const typeText = cell(r, "kind").toLowerCase();
    if (map.out >= 0 || map.in >= 0) {
      const out = parseSignedAmount(cell(r, "out"));
      const inn = parseSignedAmount(cell(r, "in"));
      if (out) [kind, amount] = ["expense", Math.abs(out)];
      else if (inn) [kind, amount] = ["income", Math.abs(inn)];
    }
    if (amount === null && map.amount >= 0) {
      const a = parseSignedAmount(cell(r, "amount"));
      if (a !== null) {
        amount = Math.abs(a);
        // A minus sign means the other way from what plain amounts are.
        if (a < 0) kind = plainIs === "expense" ? "income" : "expense";
      }
    }
    if (typeText) {
      if (/transfer|move|self/.test(typeText)) return { line, error: "Transfers are not imported: add them by hand", skip: true };
      if (/income|credit|\bcr\b|received|^in$|salary|deposit|refund/.test(typeText)) kind = "income";
      else if (/expense|debit|\bdr\b|spent|paid|^out$|withdraw/.test(typeText)) kind = "expense";
    }
    if (amount === null) return { line, error: "No amount", skip: !cell(r, "amount") && !cell(r, "out") && !cell(r, "in") };
    if (!cell(r, "account") && !fallbackAccount) return { line, error: "No account: choose one below for rows without it" };
    return {
      line,
      row: {
        date,
        kind,
        amount,
        payee: cell(r, "payee").slice(0, 120) || undefined,
        category: cell(r, "category").slice(0, 60) || undefined,
        account: cell(r, "account").slice(0, 60) || undefined,
        note: cell(r, "note").slice(0, 500) || undefined,
      },
    };
  });
}

export default function ImportPage() {
  const { data: setup } = useFinance();
  const run = useImportRows();
  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);
  const [file, setFile] = useState<SpreadsheetRead | null>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerRow, setHeaderRow] = useState(0);
  const [map, setMap] = useState<Mapping | null>(null);
  const [plainIs, setPlainIs] = useState<"expense" | "income">("expense");
  const [accountId, setAccountId] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  const sheet = file?.sheets[sheetIndex];
  const headers = sheet?.rows[headerRow] ?? [];
  const body = useMemo(() => sheet?.rows.slice(headerRow + 1) ?? [], [sheet, headerRow]);
  const parsed = useMemo(() => (map ? parseRows(body, map, plainIs, !!accountId) : []), [body, map, plainIs, accountId]);
  const good = parsed.flatMap((p) => ("row" in p ? [p.row] : []));
  const problems = parsed.filter((p): p is Extract<Parsed, { error: string }> => "error" in p && !p.skip);
  const skipped = parsed.filter((p) => "error" in p && p.skip).length;

  if (!setup) return <p className="p-6 text-center text-muted">Loading…</p>;
  const accounts = setup.accounts.filter((a) => !a.archivedOn);

  function pickSheet(read: SpreadsheetRead, index: number) {
    const rows = read.sheets[index]?.rows ?? [];
    // The heading row is the first one where some cell reads like "Date".
    const h = Math.max(
      0,
      rows.slice(0, 15).findIndex((r) => r.some((c) => /date/i.test(c))),
    );
    setSheetIndex(index);
    setHeaderRow(h);
    setMap(guessMapping(rows[h] ?? []));
  }

  async function choose(f: File | undefined) {
    if (!f) return;
    setError("");
    setResult(null);
    setReading(true);
    try {
      const read = await readSpreadsheet(f);
      if (!read.sheets.length) throw new Error("That file has no rows.");
      setFile(read);
      setFileName(f.name);
      pickSheet(read, 0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  function start() {
    if (!good.length) return setError("No rows are ready to import.");
    setError("");
    run.mutate(
      { rows: good, defaultAccountId: accountId || undefined },
      {
        onSuccess: (r) => {
          setResult(r);
          setFile(null);
        },
        onError: (e) => setError(e.message),
      },
    );
  }

  const spent = sum(good.filter((r) => r.kind === "expense").map((r) => r.amount));
  const received = sum(good.filter((r) => r.kind === "income").map((r) => r.amount));

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <Card title="Import from Excel or CSV" icon="up">
        <p className="text-[14px] text-muted">
          Choose a spreadsheet or a bank statement saved as CSV. You will match its columns and check every row before anything is added. Rows already here (same day, amount, account and payee) are
          skipped, so importing the same file twice adds nothing.
        </p>
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 self-start rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
          <Icon name="up" className="size-[18px]" />
          {reading ? "Reading…" : file ? "Choose another file" : "Choose a file"}
          <input
            type="file"
            accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {fileName && file && <p className="text-[13px] text-muted">{fileName}</p>}
        <FormMessage text={error} />
        {result && (
          <FormMessage
            ok
            text={`Added ${result.created} ${result.created === 1 ? "transaction" : "transactions"}${result.skipped ? `, skipped ${result.skipped} already here` : ""}.${result.newAccounts.length ? ` New accounts: ${result.newAccounts.join(", ")}.` : ""}${result.newCategories.length ? ` New categories: ${result.newCategories.join(", ")}.` : ""}`}
          />
        )}
        {result && (
          <Link href="/money/transactions" className="font-semibold text-accent">
            See your transactions
          </Link>
        )}
      </Card>

      {file && sheet && map && (
        <>
          <Card title="Match the columns" icon="edit">
            {file.sheets.length > 1 && (
              <Select id="imp-sheet" label="Sheet" value={String(sheetIndex)} onChange={(e) => pickSheet(file, Number(e.target.value))}>
                {file.sheets.map((s, i) => (
                  <option key={s.name + i} value={i}>
                    {s.name} ({s.rows.length} rows)
                  </option>
                ))}
              </Select>
            )}
            <Select
              id="imp-header"
              label="Headings are in row"
              value={String(headerRow)}
              onChange={(e) => {
                const h = Number(e.target.value);
                setHeaderRow(h);
                setMap(guessMapping(sheet.rows[h] ?? []));
              }}
            >
              {sheet.rows.slice(0, 15).map((r, i) => (
                <option key={i} value={i}>
                  {i + 1}: {r.filter(Boolean).slice(0, 4).join(", ").slice(0, 60)}
                </option>
              ))}
            </Select>
            {FIELDS.map((f) => (
              <Select key={f.key} id={`imp-${f.key}`} label={f.label} value={String(map[f.key])} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })}>
                <option value="-1">Not in this file</option>
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </Select>
            ))}
            <Group label="An amount with no type is">
              <Chips
                label="Plain amounts"
                options={[
                  { value: "expense", label: "Spent" },
                  { value: "income", label: "Received" },
                ]}
                value={plainIs}
                onToggle={(v) => setPlainIs(v as "expense" | "income")}
              />
              <p className="text-[13px] text-muted">A minus sign, or brackets, means the other way.</p>
            </Group>
            <Select id="imp-default-account" label={map.account >= 0 ? "Account for rows without one" : "Account"} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Choose</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            {map.category >= 0 && <p className="text-[13px] text-muted">Categories are matched by name. One not found is added, and you can merge or rename it later in Money setup.</p>}
          </Card>

          <Card title="Check before importing" icon="check" aside={`${good.length} ready`}>
            {good.length > 0 && (
              <p className="text-[14px]">
                {good.length} {good.length === 1 ? "row" : "rows"}: {format(spent)} spent, {format(received)} received
                {good.length > 0 &&
                  `, ${formatDay(good.map((r) => r.date).sort()[0], { day: "numeric", month: "short", year: "numeric" })} to ${formatDay(
                    good
                      .map((r) => r.date)
                      .sort()
                      .at(-1)!,
                    { day: "numeric", month: "short", year: "numeric" },
                  )}`}
                .
              </p>
            )}
            {problems.length > 0 && (
              <details className="text-[13px]">
                <summary className="cursor-pointer font-semibold text-bad">
                  {problems.length} {problems.length === 1 ? "row" : "rows"} will be left out
                </summary>
                <ul className="mt-1 flex flex-col gap-0.5 text-muted">
                  {problems.slice(0, 50).map((p) => (
                    <li key={p.line}>
                      Row {p.line + headerRow}: {p.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {skipped > 0 && <p className="text-[13px] text-muted">{skipped} empty, total or transfer rows are skipped.</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1 pr-2 font-semibold">Date</th>
                    <th className="py-1 pr-2 font-semibold">Paid to or from</th>
                    <th className="py-1 pr-2 font-semibold">Category</th>
                    <th className="py-1 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {good.slice(0, 30).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-1 pr-2 whitespace-nowrap">{formatDay(r.date, { day: "numeric", month: "short" })}</td>
                      <td className="max-w-40 truncate py-1 pr-2">{r.payee ?? ""}</td>
                      <td className="max-w-28 truncate py-1 pr-2 text-muted">{r.category ?? "Not sorted"}</td>
                      <td className={`py-1 text-right whitespace-nowrap tabular-nums ${r.kind === "income" ? "text-good" : ""}`}>
                        {r.kind === "income" ? "+" : "−"}
                        {format(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {good.length > 30 && <p className="pt-1 text-[13px] text-muted">and {good.length - 30} more.</p>}
            </div>
            <Button variant="primary" block disabled={run.isPending || !good.length} onClick={start}>
              {run.isPending ? "Importing…" : `Import ${good.length} ${good.length === 1 ? "row" : "rows"}`}
            </Button>
          </Card>
        </>
      )}
    </>
  );
}
