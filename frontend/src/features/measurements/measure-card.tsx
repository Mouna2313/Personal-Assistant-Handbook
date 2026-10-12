"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Empty, Field, FormMessage, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, today } from "@/lib/dates";
import { useMeasurements, useMeasureTypes, useSetMeasurements, useSetMeasureTypes, type MeasureType } from "./api";

function EditParts({ types, onClose }: { types: MeasureType[]; onClose: () => void }) {
  const save = useSetMeasureTypes();
  const [text, setText] = useState(types.map((t) => t.name).join("\n"));
  const names = text.split("\n").map((n) => n.trim()).filter(Boolean);
  const removed = types.filter((t) => !names.includes(t.name));

  return (
    <Sheet
      title="Body parts to measure"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!names.length || save.isPending} onClick={() => save.mutate(names, { onSuccess: onClose })}>
            Save list
          </Button>
        </>
      }
    >
      <TextArea id="parts" label="One per line, in the order you want them" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      {removed.length > 0 && <p className="text-[13px] text-warn">Saving removes {removed.map((t) => t.name).join(", ")} together with the measurements already saved for it.</p>}
    </Sheet>
  );
}

/** Tape measurements for any list of body parts, with the change since the first one. */
export function MeasureCard() {
  const { data: types = [] } = useMeasureTypes();
  const { data: all = [] } = useMeasurements();
  const save = useSetMeasurements();
  const [date, setDate] = useState(today());
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");

  const on = (typeId: string, day: string) => all.find((m) => m.typeId === typeId && m.date === day)?.cm;
  const history = (typeId: string) => all.filter((m) => m.typeId === typeId);
  const value = (typeId: string) => draft[typeId] ?? String(on(typeId, date) ?? "");

  function submit(e: FormEvent) {
    e.preventDefault();
    const values: Record<string, number | null> = {};
    for (const [typeId, text] of Object.entries(draft)) {
      const cm = Number(text);
      if (text.trim() && (!Number.isFinite(cm) || cm <= 0 || cm > 400)) return setError("Measurements are in centimetres, for example 86.5.");
      values[typeId] = text.trim() ? Math.round(cm * 10) / 10 : null;
    }
    setError("");
    if (Object.keys(values).length) save.mutate({ date, values }, { onSuccess: () => setDraft({}) });
  }

  return (
    <>
      <Card title="Measurements" icon="target" aside="In centimetres">
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <Field
            id="measure-date"
            label="Date"
            type="date"
            max={today()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value || today());
              setDraft({});
            }}
          />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {types.map((t) => (
              <Field
                key={t.id}
                id={`measure-${t.id}`}
                label={t.name}
                type="number"
                inputMode="decimal"
                step="0.1"
                min="1"
                max="400"
                placeholder={String(history(t.id).at(-1)?.cm ?? "")}
                value={value(t.id)}
                onChange={(e) => setDraft({ ...draft, [t.id]: e.target.value })}
              />
            ))}
          </div>
          <FormMessage text={error} />
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" variant="primary" className="flex-1" disabled={save.isPending || !Object.keys(draft).length}>
              Save measurements
            </Button>
            <Button onClick={() => setEditing(true)}>Edit list</Button>
          </div>
        </form>
        <p className="text-[13px] text-muted">Measure once a week, at the same time of day. The tape often moves before the scale does.</p>
      </Card>

      <Card title="Change so far" icon="chart">
        {all.length === 0 ? (
          <Empty>Your first and latest measurements will be compared here.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="py-1.5 font-semibold">Part</th>
                <th className="py-1.5 text-right font-semibold">First</th>
                <th className="py-1.5 text-right font-semibold">Latest</th>
                <th className="py-1.5 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody>
              {types
                .filter((t) => history(t.id).length)
                .map((t) => {
                  const list = history(t.id);
                  const change = Math.round((list.at(-1)!.cm - list[0].cm) * 10) / 10;
                  return (
                    <tr key={t.id} className="border-t border-line tabular-nums">
                      <td className="py-2 font-semibold">{t.name}</td>
                      <td className="py-2 text-right text-muted" title={formatDay(list[0].date)}>
                        {list[0].cm}
                      </td>
                      <td className="py-2 text-right" title={formatDay(list.at(-1)!.date)}>
                        {list.at(-1)!.cm}
                      </td>
                      <td className={`py-2 text-right font-bold ${change < 0 ? "text-good" : ""}`}>{list.length < 2 ? "–" : `${change > 0 ? "+" : ""}${change}`}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        )}
      </Card>

      {editing && <EditParts types={types} onClose={() => setEditing(false)} />}
    </>
  );
}
