"use client";

import { useState } from "react";
import { Button, Field, FormMessage, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { useRemoveFood, useSaveFood, type SavedFood } from "./api";

/** Adds a food to the "My foods" list, or changes or removes one. */
export function SavedFoodSheet({ food, onClose }: { food: SavedFood | null; onClose: () => void }) {
  const save = useSaveFood();
  const remove = useRemoveFood();
  const [name, setName] = useState(food?.name ?? "");
  const [amount, setAmount] = useState(food?.amount ?? "");
  const [kcal, setKcal] = useState(food ? String(food.kcal) : "");
  const [protein, setProtein] = useState(food ? String(food.protein) : "");
  const [note, setNote] = useState(food?.note ?? "");
  const [error, setError] = useState("");

  function submit() {
    const k = Number(kcal);
    const p = Number(protein || 0);
    if (!name.trim()) return setError("Give the food a name, for example Ragi kool.");
    if (!kcal || !Number.isInteger(k) || k < 0 || k > 10000) return setError("Enter the calories as a whole number. A rough figure is fine.");
    if (!Number.isFinite(p) || p < 0 || p > 1000) return setError("Protein is in grams.");
    setError("");
    save.mutate({ id: food?.id, name: name.trim(), amount: amount.trim(), kcal: k, protein: Math.round(p * 10) / 10, note: note.trim() }, { onSuccess: onClose });
  }

  return (
    <Sheet
      title={food ? "Change food" : "Add to my foods"}
      onClose={onClose}
      footer={
        <>
          {food && (
            <Button
              className="mr-auto"
              onClick={() => {
                remove.mutate(food.id);
                onClose();
              }}
            >
              Remove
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
      <Field id="saved-name" label="Food" placeholder="Ragi kool" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Field id="saved-amount" label="How much, or how it is made" placeholder="3 tablespoons ragi flour + water" maxLength={200} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <div className="flex gap-2.5">
        <Field id="saved-kcal" label="Calories (kcal)" type="number" inputMode="numeric" min="0" max="10000" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        <Field id="saved-protein" label="Protein (g)" type="number" inputMode="decimal" step="0.1" min="0" value={protein} onChange={(e) => setProtein(e.target.value)} />
      </div>
      <TextArea id="saved-note" label="Note (optional)" rows={2} maxLength={1000} placeholder="When or why you have it" value={note} onChange={(e) => setNote(e.target.value)} />
      <FormMessage text={error} />
    </Sheet>
  );
}
