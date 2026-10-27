"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Bar, Button, Card, CheckRow, Chips, Empty, Field, FormMessage, IconButton, Meter, Stepper, Tile } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { Sheet } from "@/components/ui/sheet";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { useDays, useUpdateDay } from "@/features/days/api";
import { dietFor, EVERY_DAY, totals, useAddMeal, useDiet, useFoods, useMeals, useRemoveMeal, useSetPlannedMeal, type DietSlot, type Meal, type SavedFood } from "@/features/food/api";
import { DietSlotSheet } from "@/features/food/diet-slot-sheet";
import { SavedFoodSheet } from "@/features/food/saved-food-sheet";
import { useProfile } from "@/features/profile/api";
import { formatTime, lastDays, today } from "@/lib/dates";

const KINDS = ["Breakfast", "Lunch", "Dinner", "Snack", "Drink"].map((k) => ({ value: k, label: k }));

/** Morning meals are amber, daytime green, evening pink, night purple. */
const slotColor = (time: string | null) => {
  const hour = time ? Number(time.slice(0, 2)) : 12;
  return hour < 10 ? "#E08A2C" : hour < 16 ? "#2FA38A" : hour < 19 ? "#D6457F" : "#8A5FD0";
};

function defaultKind() {
  const hour = new Date().getHours();
  return hour < 11 ? "Breakfast" : hour < 15 ? "Lunch" : hour < 18 ? "Snack" : "Dinner";
}

function AddFood({ date, recent, onClose }: { date: string; recent: Meal[]; onClose: () => void }) {
  const add = useAddMeal();
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [kind, setKind] = useState(defaultKind());
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const k = Number(kcal);
    const p = Number(protein || 0);
    if (!name.trim()) return setError("What did you eat?");
    if (!kcal || !Number.isInteger(k) || k < 0 || k > 10000) return setError("Enter the calories as a whole number. A rough figure is fine.");
    if (!Number.isFinite(p) || p < 0 || p > 1000) return setError("Protein is in grams.");
    add.mutate({ date, name: name.trim(), slot: kind, kcal: k, protein: Math.round(p * 10) / 10 }, { onSuccess: onClose });
  }

  return (
    <Sheet title="Log other food" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {recent.length > 0 && (
          <Chips
            label="Eaten before"
            options={recent.map((m) => ({ value: m.id, label: m.name }))}
            value={null}
            onToggle={(id) => {
              const m = recent.find((r) => r.id === id)!;
              setName(m.name);
              setKcal(String(m.kcal));
              setProtein(String(m.protein));
              setKind(m.slot);
            }}
          />
        )}
        <Field id="food-name" label="Food" placeholder="1 slice of cake" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex gap-2.5">
          <Field id="food-kcal" label="Calories (kcal)" type="number" inputMode="numeric" min="0" max="10000" value={kcal} onChange={(e) => setKcal(e.target.value)} />
          <Field id="food-protein" label="Protein (g)" type="number" inputMode="decimal" step="0.1" min="0" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </div>
        <Chips label="Meal" options={KINDS} value={kind} onToggle={setKind} />
        <FormMessage text={error} />
        <Button type="submit" variant="primary" block disabled={add.isPending}>
          Add to the day
        </Button>
      </form>
    </Sheet>
  );
}

export default function FoodPage() {
  const { data: diet = [] } = useDiet();
  const { data: meals = [] } = useMeals();
  const { data: profile } = useProfile();
  const days = useDays();
  const updateDay = useUpdateDay();
  const setPlanned = useSetPlannedMeal();
  const removeMeal = useRemoveMeal();
  const addMeal = useAddMeal();
  const { data: foods = [] } = useFoods();

  const [date, setDate] = useState(today());
  const [adding, setAdding] = useState(false);
  const [slotSheet, setSlotSheet] = useState<DietSlot | "new" | null>(null);
  const [foodSheet, setFoodSheet] = useState<SavedFood | "new" | null>(null);

  const target = profile?.calorieTarget ?? 1600;
  const proteinTarget = profile?.proteinTarget ?? 100;
  const glasses = profile?.waterGlasses ?? 12;

  const mealsOn = (d: string) => meals.filter((m) => m.date === d);
  const dayMeals = mealsOn(date);
  const eaten = totals(dayMeals);
  const plan = dietFor(diet, date);
  const planned = totals(plan.map((p) => ({ ...p.item, id: "", date, name: "", slot: "", dietSlotId: null })));
  const isEaten = (slotId: string) => dayMeals.some((m) => m.dietSlotId === slotId);
  const others = dayMeals.filter((m) => !m.dietSlotId);
  const water = days.get(date).water ?? 0;

  // What happened on a day, for the streak and the calendar.
  const dayState = (d: string) => {
    const list = mealsOn(d);
    const due = dietFor(diet, d);
    const done = due.filter((p) => list.some((m) => m.dietSlotId === p.slot.id)).length;
    return { any: list.length > 0, full: due.length > 0 && done === due.length, kcal: totals(list).kcal };
  };
  const streak = streakOf((d) => dayState(d).full);
  const fortnight = lastDays(14);

  // The last few different foods logged by hand, as one-tap suggestions.
  const recent = [...new Map(meals.filter((m) => !m.dietSlotId).map((m) => [m.name.toLowerCase(), m])).values()].slice(-6).reverse();

  return (
    <>
      <Hero scene="food" title={`${eaten.kcal} of ${target} kcal`}>
        <p>
          {eaten.protein} g of {proteinTarget} g protein. {eaten.kcal > target ? `${eaten.kcal - target} kcal over today.` : `${target - eaten.kcal} kcal left for the day.`}
        </p>
        <HeroBar value={eaten.kcal} max={target} />
      </Hero>

      <DayNav date={date} onChange={setDate} />

      <Card title="Planned meals" icon="food" aside={plan.length ? `${plan.filter((p) => isEaten(p.slot.id)).length} of ${plan.length} eaten` : undefined}>
        {plan.length === 0 ? (
          <Empty>Nothing is planned for this day. Set up your diet plan below, and each meal becomes one tap to log.</Empty>
        ) : (
          <div className="flex flex-col">
            {plan.map(({ slot, item }) => (
              <CheckRow
                key={slot.id}
                done={isEaten(slot.id)}
                onToggle={() => setPlanned.mutate({ date, slot, item, eaten: !isEaten(slot.id) })}
                lead={<Tile icon="food" color={slotColor(slot.time)} />}
                title={item.text}
                sub={`${slot.name}${slot.time ? `, ${formatTime(slot.time)}` : ""} · ${item.kcal} kcal · ${item.protein} g protein`}
              />
            ))}
          </div>
        )}
        {plan.length > 0 && (
          <p className="text-center text-[13px] text-muted">
            The full plan for this day comes to {planned.kcal} kcal and {planned.protein} g protein.
          </p>
        )}
      </Card>

      <Card title="Anything else" icon="plus" aside="Off-plan food counts too">
        {others.length === 0 ? (
          <Empty>Ate something that is not on the plan? Log it here so the day’s total stays true.</Empty>
        ) : (
          <ul className="flex flex-col">
            {others.map((m) => (
              <li key={m.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{m.name}</span>
                  <span className="block text-[13px] text-muted">
                    {m.slot} · {m.kcal} kcal · {m.protein} g protein
                  </span>
                </span>
                <IconButton icon="trash" label={`Remove ${m.name}`} danger onClick={() => removeMeal.mutate(m.id)} />
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setAdding(true)}>
          <Icon name="plus" className="size-[18px]" />
          Log other food
        </Button>
      </Card>

      <Card title="My foods" icon="book" aside="Kept for reference">
        {foods.length === 0 ? (
          <Empty>Keep recipes and foods you have now and then, with their calories, so they are ready when you need them.</Empty>
        ) : (
          <ul className="flex flex-col">
            {foods.map((f) => (
              <li key={f.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <button type="button" onClick={() => setFoodSheet(f)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left" aria-label={`Change ${f.name}`}>
                  <Tile icon="food" seed={f.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{f.name}</span>
                    {f.amount && <span className="block text-[13px] text-ink">{f.amount}</span>}
                    <span className="block text-[13px] text-muted">
                      {f.kcal} kcal · {f.protein} g protein
                      {f.note && ` · ${f.note}`}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => addMeal.mutate({ date, name: f.amount ? `${f.name} (${f.amount})`.slice(0, 120) : f.name, slot: defaultKind(), kcal: f.kcal, protein: f.protein })}
                  className="min-h-9 flex-none cursor-pointer rounded-full border border-accent px-3 text-xs font-bold text-accent"
                  aria-label={`Log ${f.name} for ${date === today() ? "today" : "this day"}`}
                >
                  Log it
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setFoodSheet("new")}>
          <Icon name="plus" className="size-[18px]" />
          Add a food
        </Button>
      </Card>

      <Card title="Day so far" icon="chart">
        <Meter label="Calories" value={eaten.kcal} target={target} unit="kcal" limit />
        <Meter label="Protein" value={eaten.protein} target={proteinTarget} unit="g" />
      </Card>

      <Card title="Water" icon="glass" aside={`Target ${glasses} glasses`}>
        <Stepper label="glasses of water" value={water} max={60} unit="glasses" onChange={(v) => updateDay.mutate({ date, patch: { water: v } })} />
        <Bar value={water} max={glasses} />
      </Card>

      <StreakCard streak={streak} icon="food" first="First day" firstLong="one day with every planned meal eaten" totalLabel="Days on plan" note="A day counts when every meal planned for it is ticked." />

      <Card title="Last 14 days" icon="chart" aside="Calories eaten">
        <MiniBars values={fortnight.map((d) => dayState(d).kcal || null)} labels={fortnight.map((d) => String(Number(d.slice(8))))} unit="kcal" name="Calories eaten over the last 14 days" target={target} />
      </Card>

      <Card title="Last 4 weeks" icon="food">
        <CalGrid
          onPick={setDate}
          cell={(d) => {
            const s = dayState(d);
            return s.full ? { tone: "full", tip: `on plan, ${s.kcal} kcal` } : s.any ? { tone: "part", tip: `${s.kcal} kcal logged` } : { tone: "miss", tip: "nothing logged" };
          }}
          legend={
            <>
              <LegendDot tone="full">Whole plan eaten</LegendDot>
              <LegendDot tone="part">Some food logged</LegendDot>
              <LegendDot tone="miss">Nothing logged</LegendDot>
            </>
          }
        />
      </Card>

      <Card title="Your diet plan" icon="edit" aside="Tap a meal to change it">
        {diet.length === 0 ? (
          <Empty>Add your meal times, and what you usually eat at each one.</Empty>
        ) : (
          <ul className="flex flex-col">
            {[...diet]
              .sort((a, b) => ((a.time ?? "12:00") < (b.time ?? "12:00") ? -1 : 1))
              .map((slot) => {
                const usual = slot.items.find((i) => i.weekday === EVERY_DAY);
                const special = slot.items.filter((i) => i.weekday !== EVERY_DAY).length;
                return (
                  <li key={slot.id} className="border-t border-line first:border-t-0">
                    <button type="button" onClick={() => setSlotSheet(slot)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
                      <Tile icon="food" color={slotColor(slot.time)} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {slot.name}
                          {slot.time && <span className="ml-2 text-[13px] font-medium text-muted">{formatTime(slot.time)}</span>}
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {usual ? `${usual.text} · ${usual.kcal} kcal` : "Nothing set for every day"}
                          {special > 0 && ` · ${special} ${special === 1 ? "day differs" : "days differ"}`}
                        </span>
                      </span>
                      <Icon name="edit" className="size-[18px] flex-none text-muted" />
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
        <Button block onClick={() => setSlotSheet("new")}>
          <Icon name="plus" className="size-[18px]" />
          Add a meal time
        </Button>
      </Card>

      {foodSheet && <SavedFoodSheet food={foodSheet === "new" ? null : foodSheet} onClose={() => setFoodSheet(null)} />}
      {adding && <AddFood date={date} recent={recent} onClose={() => setAdding(false)} />}
      {slotSheet && <DietSlotSheet slot={slotSheet === "new" ? null : slotSheet} onClose={() => setSlotSheet(null)} />}
    </>
  );
}
