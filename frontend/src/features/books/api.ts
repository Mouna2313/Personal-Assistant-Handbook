"use client";

import { api } from "@/lib/api";
import { useAction, useLoad } from "@/lib/query";

export type Shelf = "want" | "reading" | "done" | "paused";
export type NoteType = "quote" | "note" | "word";

export interface BookNote {
  id: string;
  type: NoteType;
  text: string;
  page: number | null;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  pages: number;
  page: number;
  genre: string;
  format: string;
  shelf: Shelf;
  startedOn: string | null;
  finishedOn: string | null;
  rating: number | null;
  review: string;
  coverUrl: string | null;
  notes: BookNote[];
}

/** The fields that can be sent when adding or changing a book. */
export type BookInput = Partial<Omit<Book, "id" | "notes" | "coverUrl">> & { coverFileId?: string | null };

export const SHELVES: { value: Shelf; label: string }[] = [
  { value: "reading", label: "Reading" },
  { value: "want", label: "Want to read" },
  { value: "done", label: "Finished" },
  { value: "paused", label: "Paused" },
];

export const useBooks = () => useLoad<Book[]>("books", "/books");

export const useAddBook = () => useAction<BookInput & { title: string }, Book>((body) => api("/books", { method: "POST", body }), ["books"]);

export const useUpdateBook = () =>
  useAction<{ id: string; patch: BookInput }, Book, Book[]>(({ id, patch }) => api(`/books/${id}`, { method: "PATCH", body: patch }), ["books"], {
    key: "books",
    apply: (list, { id, patch }) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)),
  });

export const useRemoveBook = () => useAction<string, void>((id) => api(`/books/${id}`, { method: "DELETE" }), ["books"]);

export const useAddBookNote = () =>
  useAction<{ bookId: string; type: NoteType; text: string; page: number | null }, BookNote>(
    ({ bookId, ...body }) => api(`/books/${bookId}/notes`, { method: "POST", body }),
    ["books"],
  );

export const useRemoveBookNote = () =>
  useAction<{ bookId: string; noteId: string }, void>(({ bookId, noteId }) => api(`/books/${bookId}/notes/${noteId}`, { method: "DELETE" }), ["books"]);
