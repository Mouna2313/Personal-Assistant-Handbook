"use client";

import { useRef, useState } from "react";
import { useToast } from "@/app/providers";
import { Icon } from "@/components/icons";
import { Button, Card, Empty } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, today } from "@/lib/dates";
import { useAddPhoto, usePhotos, useRemovePhoto, type Photo } from "./api";

/** Dated progress photos of one kind, with a button to add one from the camera or gallery. */
export function PhotoCard({ kind, title, hint }: { kind: Photo["kind"]; title: string; hint: string }) {
  const { data: all = [] } = usePhotos();
  const add = useAddPhoto();
  const remove = useRemovePhoto();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<Photo | null>(null);
  const photos = all.filter((p) => p.kind === kind);

  return (
    <Card title={title} icon="camera" aside={`${photos.length} ${photos.length === 1 ? "photo" : "photos"}`}>
      <p className="text-[13px] text-muted">{hint}</p>
      {photos.length === 0 ? (
        <Empty>No photos yet. The first one is your starting point.</Empty>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setOpen(p)} className="relative block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-track" aria-label={`Photo from ${formatDay(p.date)}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" className="size-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1 py-0.5 text-center text-[11px] font-semibold text-white">{formatDay(p.date, { day: "numeric", month: "short" })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Choose a photo"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) add.mutate({ file, date: today(), kind }, { onSuccess: () => toast("Photo saved.") });
        }}
      />
      <Button block disabled={add.isPending} onClick={() => input.current?.click()}>
        <Icon name="camera" className="size-[18px]" />
        {add.isPending ? "Saving…" : "Add a photo"}
      </Button>

      {open && (
        <Sheet
          title={formatDay(open.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          onClose={() => setOpen(null)}
          footer={
            <Button
              onClick={() => {
                remove.mutate(open.id);
                setOpen(null);
              }}
            >
              <Icon name="trash" className="size-[18px]" />
              Delete photo
            </Button>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.url} alt="" className="w-full rounded-xl" />
        </Sheet>
      )}
    </Card>
  );
}
