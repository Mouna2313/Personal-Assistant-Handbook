import type { ReactNode } from "react";

export type Scene = "night" | "dawn" | "day" | "dusk" | "care" | "books" | "cycle" | "medicines" | "activity" | "food" | "body" | "screen" | "money";

/** These pictures sit on the right, so the words keep clear of them. */
const ART_RIGHT: Scene[] = ["cycle", "medicines", "activity", "food", "body", "screen", "money"];

/** The illustrated banner at the top of a section. The pictures live in /public/scenes. */
export function Hero({ scene, title, children }: { scene: Scene; title: string; children?: ReactNode }) {
  const right = ART_RIGHT.includes(scene);
  return (
    <div className="relative flex min-h-[216px] flex-col justify-end gap-2.5 overflow-hidden rounded-[20px] bg-[#241637] px-5 py-6 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/scenes/${scene}.svg`} alt="" className="absolute inset-0 size-full" />
      <div className={`absolute inset-0 ${right ? "bg-[linear-gradient(90deg,rgba(30,12,40,.72)_0%,rgba(30,12,40,.35)_55%,rgba(30,12,40,0)_82%)]" : "bg-[linear-gradient(180deg,rgba(22,12,30,0)_10%,rgba(22,12,30,.88)_100%)]"}`} />
      <h2 className={`relative text-[23px] font-bold text-white ${right ? "pr-[124px]" : ""}`}>{title}</h2>
      <div className={`relative flex flex-col gap-2.5 text-[#F1E6F2] ${right ? "pr-[124px]" : ""}`}>{children}</div>
    </div>
  );
}

/** A thin white progress line for use inside a Hero. */
export function HeroBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/30">
      <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
    </div>
  );
}
