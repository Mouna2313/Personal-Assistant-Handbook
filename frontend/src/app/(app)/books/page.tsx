"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Bar, Button, Card, CheckRow, Empty, Field, Stat, Tabs, Tile } from "@/components/ui";
import { Hero, HeroBar } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { SHELVES, useBooks, useUpdateBook, type Book, type Shelf } from "@/features/books/api";
import { BookSheet, Cover } from "@/features/books/book-sheet";
import { useDays, useUpdateDay } from "@/features/days/api";
import { useProfile } from "@/features/profile/api";
import { addDays, diffDays, formatDay, lastDays, today } from "@/lib/dates";

/** When a book will be finished at the pace of the last two weeks. */
function finishEstimate(book: Book, pagesPerDay: number) {
  if (!book.pages || book.page >= book.pages || pagesPerDay <= 0) return "";
  const daysLeft = Math.ceil((book.pages - book.page) / pagesPerDay);
  return `About ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left at your pace, around ${formatDay(addDays(today(), daysLeft), { day: "numeric", month: "short" })}.`;
}

export default function BooksPage() {
  const { data: books = [] } = useBooks();
  const { data: profile } = useProfile();
  const days = useDays();
  const updateDay = useUpdateDay();
  const updateBook = useUpdateBook();

  const [shelf, setShelf] = useState<Shelf>("reading");
  const [sheet, setSheet] = useState<Book | "new" | null>(null);

  const now = today();
  const day = days.get(now);
  const dailyPages = profile?.readingDailyPages ?? 0;
  const yearGoal = profile?.readingYearGoal ?? 12;
  const reading = books.filter((b) => b.shelf === "reading");
  const finishedThisYear = books.filter((b) => b.shelf === "done" && b.finishedOn?.startsWith(now.slice(0, 4))).length;
  const fortnight = lastDays(14);
  const recentPages = fortnight.reduce((sum, d) => sum + days.get(d).readPages, 0);
  const pace = recentPages / 14;
  const streak = streakOf((d) => days.get(d).readToday);
  const onShelf = books.filter((b) => b.shelf === shelf);
  // The sheet shows the live copy, so notes added inside it appear at once.
  const open = sheet && sheet !== "new" ? (books.find((b) => b.id === sheet.id) ?? null) : null;

  /** Moves the bookmark, and counts the pages towards today when it moved forward. */
  function setPage(book: Book, page: number) {
    const gained = page - book.page;
    updateBook.mutate({ id: book.id, patch: { page } });
    if (gained > 0) updateDay.mutate({ date: now, patch: { readToday: true, readPages: day.readPages + gained } });
  }

  return (
    <>
      <Hero scene="books" title={reading[0] ? reading[0].title : "Your bookshelf"}>
        <p>
          {reading[0] ? `${reading[0].author ? `${reading[0].author}. ` : ""}` : ""}
          {finishedThisYear} of {yearGoal} books finished this year.
        </p>
        <HeroBar value={finishedThisYear} max={yearGoal} />
      </Hero>

      <Card title="Today’s reading" icon="book" aside={dailyPages ? `Goal ${dailyPages} pages` : undefined}>
        <CheckRow done={day.readToday} onToggle={() => updateDay.mutate({ date: now, patch: { readToday: !day.readToday } })} lead={<Tile icon="book" color="#8A5FD0" />} title="I read today" sub="Even a few pages keep the streak going" />
        <Field
          key={day.readPages}
          id="read-pages"
          label="Pages read today"
          type="number"
          inputMode="numeric"
          min="0"
          max="5000"
          defaultValue={day.readPages || ""}
          hint="Updating a book’s page below adds to this for you."
          onBlur={(e) => {
            const pages = Math.max(0, Math.round(Number(e.target.value || 0)));
            if (pages !== day.readPages && pages <= 5000) updateDay.mutate({ date: now, patch: { readPages: pages, readToday: pages > 0 || day.readToday } });
          }}
        />
        {dailyPages > 0 && <Bar value={day.readPages} max={dailyPages} />}
      </Card>

      {reading.map((book) => (
        <Card key={book.id}>
          <div className="flex gap-3.5">
            <button type="button" onClick={() => setSheet(book)} className="cursor-pointer" aria-label={`Open ${book.title}`}>
              <Cover book={book} className="h-[120px] w-[82px]" />
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <h2 className="text-[17px] font-bold leading-snug">{book.title}</h2>
                <p className="text-[13px] text-muted">
                  {book.author || "Reading now"}
                  {book.startedOn && ` · day ${diffDays(book.startedOn, now) + 1}`}
                </p>
              </div>
              {book.pages > 0 && (
                <>
                  <Bar value={book.page} max={book.pages} />
                  <p className="text-[13px] tabular-nums text-muted">
                    Page {book.page} of {book.pages} · {Math.round((book.page / book.pages) * 100)}%
                  </p>
                </>
              )}
              <div className="flex items-end gap-2">
                <Field
                  key={book.page}
                  id={`page-${book.id}`}
                  label="Now on page"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={book.pages || 20000}
                  defaultValue={book.page || ""}
                  onBlur={(e) => {
                    const page = Math.round(Number(e.target.value || 0));
                    if (page !== book.page && page >= 0 && (!book.pages || page <= book.pages)) setPage(book, page);
                  }}
                />
                <Button onClick={() => updateBook.mutate({ id: book.id, patch: { shelf: "done" } })}>Finished</Button>
              </div>
            </div>
          </div>
          {finishEstimate(book, pace) && <p className="text-[13px] text-muted">{finishEstimate(book, pace)}</p>}
        </Card>
      ))}

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={recentPages} label="Pages, 14 days" accent />
        <Stat value={books.filter((b) => b.shelf === "done").length} label="Books finished" />
        <Stat value={books.reduce((sum, b) => sum + b.notes.length, 0)} label="Notes kept" />
      </div>

      <Card title="Bookshelf" icon="book" aside={`${books.length} ${books.length === 1 ? "book" : "books"}`}>
        <Tabs label="Shelf" value={shelf} onChange={setShelf} options={SHELVES.map((s) => ({ value: s.value, label: `${s.label.split(" ")[0]} ${books.filter((b) => b.shelf === s.value).length}` }))} />
        {onShelf.length === 0 ? (
          <Empty>{shelf === "want" ? "Books you want to read next go here." : shelf === "done" ? "Finished books will collect here." : shelf === "paused" ? "Nothing paused." : "You are not reading anything right now."}</Empty>
        ) : (
          <ul className="flex flex-col">
            {onShelf.map((book) => (
              <li key={book.id} className="flex items-center gap-3 border-t border-line first:border-t-0">
                <button type="button" onClick={() => setSheet(book)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 text-left">
                  <Cover book={book} className="h-[62px] w-[43px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{book.title}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[book.author, book.genre, book.shelf === "done" && book.finishedOn ? `finished ${formatDay(book.finishedOn, { day: "numeric", month: "short", year: "numeric" })}` : ""].filter(Boolean).join(" · ") || "No details yet"}
                    </span>
                    {book.rating !== null && <span className="block text-[13px] text-accent">{"★".repeat(book.rating)}</span>}
                  </span>
                </button>
                {book.shelf !== "reading" && book.shelf !== "done" && (
                  <button type="button" onClick={() => updateBook.mutate({ id: book.id, patch: { shelf: "reading" } })} className="min-h-9 flex-none cursor-pointer rounded-full bg-accent px-3.5 text-xs font-bold text-on-accent">
                    Start
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setSheet("new")}>
          <Icon name="plus" className="size-[18px]" />
          Add a book
        </Button>
      </Card>

      <StreakCard streak={streak} icon="book" first="First day" firstLong="one day of reading" totalLabel="Days read" note="A day counts when you tick “I read today” or move a bookmark forward." />

      <Card title="Last 14 days" icon="chart" aside="Pages read">
        <MiniBars values={fortnight.map((d) => days.get(d).readPages || null)} labels={fortnight.map((d) => String(Number(d.slice(8))))} unit="pages" name="Pages read over the last 14 days" target={dailyPages || undefined} />
      </Card>

      <Card title="Last 4 weeks" icon="book">
        <CalGrid
          cell={(d) => (days.get(d).readToday ? { tone: "full", tip: `read${days.get(d).readPages ? `, ${days.get(d).readPages} pages` : ""}` } : { tone: "miss", tip: "no reading" })}
          legend={
            <>
              <LegendDot tone="full">Read</LegendDot>
              <LegendDot tone="miss">Did not read</LegendDot>
            </>
          }
        />
      </Card>

      {sheet && <BookSheet key={open?.id ?? "new"} book={open} onClose={() => setSheet(null)} />}
    </>
  );
}
