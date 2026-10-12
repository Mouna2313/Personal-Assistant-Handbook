"use client";

import { useRef, useState } from "react";
import { useToast } from "@/app/providers";
import { Icon } from "@/components/icons";
import { Button, Chips, Empty, Field, FormMessage, Group, IconButton, Rating, Tabs, TextArea } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { ApiError } from "@/lib/api";
import { uploadImage } from "../photos/api";
import { SHELVES, useAddBook, useAddBookNote, useRemoveBook, useRemoveBookNote, useUpdateBook, type Book, type BookInput, type NoteType, type Shelf } from "./api";

/** A book's cover, or a coloured block with its title when it has none. */
export function Cover({ book, className = "h-[84px] w-[58px]" }: { book: Pick<Book, "title" | "coverUrl">; className?: string }) {
  let hue = 0;
  for (const ch of book.title) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return book.coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={book.coverUrl} alt="" loading="lazy" className={`${className} flex-none rounded-md object-cover shadow`} />
  ) : (
    <span className={`${className} flex flex-none items-center justify-center overflow-hidden rounded-md p-1 text-center text-[10px] font-bold leading-tight text-white shadow`} style={{ background: `linear-gradient(160deg, hsl(${hue} 45% 42%), hsl(${(hue + 40) % 360} 50% 30%))` }}>
      {book.title.slice(0, 28)}
    </span>
  );
}

const NOTE_TYPES: { value: NoteType; label: string }[] = [
  { value: "quote", label: "Quote" },
  { value: "note", label: "Note" },
  { value: "word", label: "New word" },
];

function Notes({ book }: { book: Book }) {
  const add = useAddBookNote();
  const remove = useRemoveBookNote();
  const [type, setType] = useState<NoteType>("quote");
  const [text, setText] = useState("");
  const [page, setPage] = useState("");

  return (
    <>
      <Chips label="Kind of note" options={NOTE_TYPES} value={type} onToggle={setType} />
      <TextArea id="note-text" label={type === "quote" ? "The line you want to keep" : type === "word" ? "The word and what it means" : "Your note"} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex items-end gap-2.5">
        <Field id="note-page" label="Page (optional)" type="number" inputMode="numeric" min="0" value={page} onChange={(e) => setPage(e.target.value)} />
        <Button
          variant="primary"
          disabled={!text.trim() || add.isPending}
          onClick={() =>
            add.mutate(
              { bookId: book.id, type, text: text.trim(), page: page.trim() ? Math.round(Number(page)) : null },
              {
                onSuccess: () => {
                  setText("");
                  setPage("");
                },
              },
            )
          }
        >
          Save note
        </Button>
      </div>
      {book.notes.length === 0 ? (
        <Empty>Quotes, notes and new words from this book will be kept here.</Empty>
      ) : (
        <ul className="flex flex-col">
          {book.notes.map((n) => (
            <li key={n.id} className="flex items-start gap-2 border-t border-line py-2.5 first:border-t-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-accent">
                  {NOTE_TYPES.find((t) => t.value === n.type)?.label ?? "Note"}
                  {n.page !== null && <span className="text-muted"> · page {n.page}</span>}
                </span>
                <span className={`block whitespace-pre-wrap ${n.type === "quote" ? "italic" : ""}`}>{n.text}</span>
              </span>
              <IconButton icon="trash" label="Remove this note" danger onClick={() => remove.mutate({ bookId: book.id, noteId: n.id })} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Adds a book, or opens one to change its details, shelf, rating and notes. */
export function BookSheet({ book, onClose }: { book: Book | null; onClose: () => void }) {
  const addBook = useAddBook();
  const updateBook = useUpdateBook();
  const removeBook = useRemoveBook();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"details" | "notes">("details");
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [pages, setPages] = useState(book?.pages ? String(book.pages) : "");
  const [page, setPage] = useState(book?.page ? String(book.page) : "");
  const [genre, setGenre] = useState(book?.genre ?? "");
  const [format, setFormat] = useState(book?.format ?? "");
  const [shelf, setShelf] = useState<Shelf>(book?.shelf ?? "want");
  const [rating, setRating] = useState<number | null>(book?.rating ?? null);
  const [review, setReview] = useState(book?.review ?? "");
  const [cover, setCover] = useState<{ id: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function pickCover(file: File) {
    setUploading(true);
    try {
      setCover(await uploadImage(file, 800));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That picture could not be used.");
    } finally {
      setUploading(false);
    }
  }

  function save() {
    const total = pages.trim() ? Math.round(Number(pages)) : 0;
    const at = page.trim() ? Math.round(Number(page)) : 0;
    if (!title.trim()) return setError("Enter the title of the book.");
    if (!Number.isFinite(total) || total < 0 || total > 20000 || !Number.isFinite(at) || at < 0) return setError("Pages should be whole numbers.");
    if (total && at > total) return setError("The page you are on is past the end of the book.");
    setError("");
    const input: BookInput & { title: string } = { title: title.trim(), author: author.trim(), pages: total, page: at, genre: genre.trim(), format, shelf, rating, review: review.trim(), ...(cover ? { coverFileId: cover.id } : {}) };
    if (book) updateBook.mutate({ id: book.id, patch: input }, { onSuccess: onClose });
    else addBook.mutate(input, { onSuccess: onClose });
  }

  return (
    <Sheet
      title={book ? book.title : "Add a book"}
      onClose={onClose}
      footer={
        tab === "details" ? (
          <>
            {book && (
              <Button
                className="mr-auto"
                onClick={() => {
                  removeBook.mutate(book.id);
                  onClose();
                }}
              >
                Remove
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={addBook.isPending || updateBook.isPending || uploading} onClick={save}>
              Save
            </Button>
          </>
        ) : undefined
      }
    >
      {book && (
        <Tabs
          label="Part of the book"
          value={tab}
          onChange={setTab}
          options={[
            { value: "details", label: "Details" },
            { value: "notes", label: `Notes (${book.notes.length})` },
          ]}
        />
      )}

      {tab === "notes" && book ? (
        <Notes book={book} />
      ) : (
        <>
          <div className="flex items-center gap-3.5">
            <Cover book={{ title: title || "New book", coverUrl: cover?.url ?? book?.coverUrl ?? null }} className="h-[104px] w-[72px]" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Choose a cover picture" onChange={(e) => e.target.files?.[0] && pickCover(e.target.files[0])} />
              <Button disabled={uploading} onClick={() => fileInput.current?.click()}>
                <Icon name="camera" className="size-[18px]" />
                {uploading ? "Uploading…" : "Cover picture"}
              </Button>
              <span className="text-[13px] text-muted">Optional. A photo of the front cover works well.</span>
            </div>
          </div>
          <Field id="book-title" label="Title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Field id="book-author" label="Author" maxLength={120} value={author} onChange={(e) => setAuthor(e.target.value)} />
          <div className="flex gap-2.5">
            <Field id="book-pages" label="Pages in the book" type="number" inputMode="numeric" min="0" value={pages} onChange={(e) => setPages(e.target.value)} />
            <Field id="book-page" label="Page you are on" type="number" inputMode="numeric" min="0" value={page} onChange={(e) => setPage(e.target.value)} />
          </div>
          <Field id="book-genre" label="Genre" placeholder="Memoir" maxLength={40} value={genre} onChange={(e) => setGenre(e.target.value)} />
          <Group label="Format">
            <Chips label="Format" options={["Paper", "E-book", "Audio"].map((f) => ({ value: f, label: f }))} value={format} onToggle={(f) => setFormat(format === f ? "" : f)} />
          </Group>
          <Group label="Shelf">
            <Chips label="Shelf" options={SHELVES} value={shelf} onToggle={setShelf} />
          </Group>
          {shelf === "done" && (
            <>
              <Rating label="Your rating" value={rating} onChange={setRating} low="Not for me" high="Loved it" />
              <TextArea id="book-review" label="What you thought of it" rows={3} maxLength={4000} value={review} onChange={(e) => setReview(e.target.value)} />
            </>
          )}
          <FormMessage text={error} />
        </>
      )}
    </Sheet>
  );
}
