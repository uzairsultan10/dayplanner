# Day Planner

A small personal planner for tasks, meetings and reminders, for both work and personal life.
Built with [Astro](https://astro.build) and [Tailwind CSS v4](https://tailwindcss.com).
There is no backend, database or login: everything is stored in your browser's `localStorage`.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:4321
```

```bash
npm run build    # static site in ./dist
npm run preview  # serve the production build locally
```

## Scripts

| Command             | What it does                                                               |
| ------------------- | -------------------------------------------------------------------------- |
| `npm run dev`       | Start the dev server                                                       |
| `npm run build`     | Build the static site into `dist/`                                         |
| `npm run preview`   | Serve the production build locally                                         |
| `npm test`          | Run the unit tests once with Vitest                                        |
| `npm run check`     | Prettier (check mode) + `astro check` + the tests, as run before a release |
| `npm run typecheck` | `astro check` only                                                         |
| `npm run format`    | Format everything with Prettier                                            |

## Features

- Add items with title, kind (task / meeting / reminder), category (work / personal), date
  (defaults to today), optional time and notes. Meetings require a time; titles can't be empty.
- Items grouped by day: today first, then upcoming days, then past days. Within a day they are
  sorted by time, untimed items last, and done items sink to the bottom.
- Kind and category badges; meeting times are shown prominently.
- Done checkbox (strikethrough when done), edit in a modal dialog, delete with an inline
  confirmation.
- **Undo after delete:** a toast with an Undo button stays for about 5 seconds (it pauses while
  you hover or focus it) and puts the item back in its original position.
- **Overdue:** open items dated before today are highlighted and tagged, and there is an
  Overdue view. An item due today is never overdue until the day rolls over, even if its time has
  passed. The page updates itself at midnight.
- Filters that combine: view (Today, Upcoming, Overdue, Done, All) and category (All, Work,
  Personal). When a filter shows nothing, a message explains why and offers "Show everything".
- Summary: items due today, meetings today, items still open.
- **Export / Import:** Export downloads `day-planner-YYYY-MM-DD.json`. Import validates every item
  with the same rules as the form, reports how many were imported and how many were rejected (with
  reasons), and asks whether to **merge** (existing items kept, same-ID items skipped) or
  **replace** your current list.
- **Safe storage:** data is saved as `{ "version": 1, "items": [...] }`. Missing, corrupted or
  unknown-version data never crashes the app: it starts empty and shows a notice, and the unreadable
  data is kept under `day-planner:items:v1:backup`. Storage errors (quota full, storage disabled)
  show a visible message.

## Project structure

```
src/
  config/index.ts        Site settings, option lists, badge styles, limits
  types/index.ts         Item and related types
  layouts/Layout.astro   Page shell
  components/            Small .astro components (rendering only)
  icons/                 SVG icon components
  pages/index.astro      Home page
  lib/                   Pure TypeScript logic, no DOM, covered by tests
    dates.ts             Local "today", classifyDate (today/upcoming/overdue), labels
    validation.ts        Field and item validation (shared by forms, storage, import)
    items.ts             Filter, sort, group, summarize, create/update/remove/restore
    storage.ts           Versioned load/save for localStorage (takes the storage as a parameter)
    transfer.ts          Export file name/format, import parsing, merge/replace
    *.test.ts            Vitest unit tests
  scripts/               Browser-only wiring: reads the DOM, calls src/lib, renders
    main.ts              State, rendering and events
    dom.ts, notices.ts, toast.ts, transfer-ui.ts
  styles/global.css      Tailwind import, theme tokens, shared utilities
vitest.config.ts         Test configuration
```

Path aliases (see `tsconfig.json`): `@components/*`, `@layouts/*`, `@icons/*`, `@config`, `@types`.

## Testing

```bash
npm test
```

Runs Vitest once. The tests are plain TypeScript and need no browser. They cover filtering (every
view and category combination), sorting, grouping, validation, storage (valid, corrupted, wrong
version, missing key, quota errors), import/export, undo ordering, and date boundaries (23:59 and
00:01, month and year rollover). Functions that depend on the current date take it as a parameter.

## Assumptions

- Dates and times use your device's local timezone. "Overdue" compares calendar days only.
- **Today** shows items dated today; **Upcoming** shows later days; **Overdue** shows open items
  from earlier days; **Done** shows completed items on any date; **All** shows everything.
- The summary respects the category filter but not the view filter. "Due today" and "Meetings
  today" count every item dated today, done or not; "Still open" counts all not-done items.
- The time field is always visible so tasks and reminders can have a time too; it is only required
  for meetings.
- A missing saved list (first visit) is normal and shows no notice; corrupted or unknown-version
  data does. Data from the earlier un-versioned format (a bare array) is upgraded automatically.
- Merge keeps your existing copy when an imported item has the same ID.
- Data lives only in one browser on one device. Clearing site data erases it, so export a backup.

## Ideas for next

1. Recurring items (daily, weekly, weekdays).
2. A week or month calendar view.
3. A "move overdue to today" action.
