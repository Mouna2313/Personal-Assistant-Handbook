"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Field, FormMessage, Stat } from "@/components/ui";
import { Hero } from "@/components/ui/hero";
import { MeasureCard } from "@/features/measurements/measure-card";
import { PhotoCard } from "@/features/photos/photo-card";
import { useProfile } from "@/features/profile/api";
import { useDeleteWeight, useSetWeight, useWeights } from "@/features/weight/api";
import { WeightChart } from "@/features/weight/weight-chart";
import { ApiError } from "@/lib/api";
import { formatDay, today } from "@/lib/dates";

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function BodyPage() {
  const { data: entries = [], isPending } = useWeights();
  const setWeight = useSetWeight();
  const deleteWeight = useDeleteWeight();
  const { data: profile } = useProfile();

  const [date, setDate] = useState(today());
  const [kg, setKg] = useState("");
  const [error, setError] = useState("");

  const first = entries[0];
  const latest = entries.at(-1);
  const change = first && latest ? round1(latest.kg - first.kg) : null;
  const goal = profile?.goalWeightKg ?? null;
  const toGo = goal !== null && latest ? round1(latest.kg - goal) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(kg);
    if (!kg || !Number.isFinite(value) || value < 20 || value > 400) return setError("Enter your weight in kg, for example 76.4.");
    setError("");
    try {
      await setWeight.mutateAsync({ date, kg: round1(value) });
      setKg("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That did not save. Try again.");
    }
  }

  return (
    <>
      <Hero scene="body" title={latest ? `${latest.kg} kg` : "Body and weight"}>
        <p>
          {toGo === null
            ? "Weigh in a few mornings a week and measure once a week."
            : toGo <= 0
              ? `You have reached your goal of ${goal} kg.`
              : `${toGo} kg to go to your goal of ${goal} kg.`}
        </p>
      </Hero>

      <Card title="Weigh-in" icon="scale" aside="Morning, before food">
        <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2.5">
          <Field id="weigh-date" label="Date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          <Field id="weigh-kg" label="Weight (kg)" type="number" inputMode="decimal" step="0.1" min="20" max="400" value={kg} onChange={(e) => setKg(e.target.value)} />
          <Button type="submit" variant="primary" disabled={setWeight.isPending}>
            Save
          </Button>
        </form>
        <FormMessage text={error} />
        <p className="text-[13px] text-muted">Saving again for the same day replaces that day’s weigh-in.</p>
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={latest ? latest.kg : "–"} label="Latest (kg)" accent />
        <Stat value={change === null || entries.length < 2 ? "–" : `${change > 0 ? "+" : ""}${change}`} label="Change (kg)" />
        <Stat value={entries.length} label="Weigh-ins" />
      </div>

      <Card title="Weight" icon="chart">
        {isPending ? <p className="text-[13px] text-muted">Loading…</p> : <WeightChart entries={entries} />}
      </Card>

      <Card title="History" icon="book" aside={`${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}>
        {entries.length === 0 ? (
          <p className="text-center text-[13px] text-muted">Your weigh-ins will be listed here, newest first.</p>
        ) : (
          <ul className="flex flex-col">
            {[...entries].reverse().map((entry) => (
              <li key={entry.date} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="min-w-0 flex-1">{formatDay(entry.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                <b className="tabular-nums">{entry.kg} kg</b>
                <button
                  onClick={() => deleteWeight.mutate(entry.date)}
                  aria-label={`Remove the weigh-in from ${formatDay(entry.date)}`}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-bad"
                >
                  <Icon name="trash" className="size-[18px]" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <MeasureCard />

      <PhotoCard kind="body" title="Progress photos" hint="Same spot, same light, every week or two. Only you can see these." />
    </>
  );
}
