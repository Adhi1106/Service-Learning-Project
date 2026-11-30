# Worklog: D

**Area:** Database, constraints and seed data
**Member:** Joel Thomas Mario
**What I own:** see [ROLES.md](../ROLES.md#d)

This is the record of work on the D area. Write only what was actually
done, and by whom.

## How to use this file

1. Tick the review checklist below as you complete each item.
2. Add an entry each time you work on your area, **newest first**, under "Entries" and above the build record. Use [the entry template](../templates/worklog-entry.md).
3. Never paste real children's data, passwords or keys here.

## My review checklist

To be ticked by the member who owns this area.

- [ ] I have run `npm run db:reset` and looked at the result in the app
- [ ] I have read `db/schema.sql` and `db/seed.ts` in full
- [ ] I can draw the main tables and their links from memory
- [ ] I can explain the stock trigger and the four things the database refuses
- [ ] I can point to the four planted patterns in the seed and say what each is for
- [ ] I have rehearsed my part of VIVA_GUIDE.md

## Entries

<!-- Your entries go here, newest first. Copy docs/templates/worklog-entry.md. -->

### 2026-11-30: Old databases rebuild themselves

**Who did this:** Claude (the AI coding assistant), asked by Adhira Praveen after Joel could not sign in. No team member was involved.

**What was done**
- Found while helping Joel: after pulling the redesign, a `data/caretrack.db` built from the older `db/schema.sql` stayed on the laptop, and every page after sign-in crashed with "no such column: next_consultation".
- `lib/db.ts` now stores a fingerprint of `db/schema.sql` in the database (SQLite `user_version`). On start, if the fingerprint differs, the database is rebuilt from `data/records/` automatically; signed-in users stay signed in.
- Test added in `lib/db.test.ts`.

**How it was checked**
- Ran the app against a database built from the old design: it rebuilt itself, and sign-in and the dashboard worked.
- Ran it with a broken database file: the sign-in page named the problem and the fix.
- `npm test`: 74 passing. Lint and build clean.


### 2026-11-29: Realistic records for the whole of 2026 (done by Claude at Adhira's request)

**Branch / PR:** `f1/ui-redesign` (not merged yet)

**What was done**
- Claude (AI assistant) wrote `scripts/generate-records.ts` (`npm run records:generate`). It writes every CSV in `data/records/` for 1 January up to yesterday, and the same end date always gives the same records.
- **Children:** 52, with everyday Kannada names and only a few initials. Classes 1 to 10 are uneven (2 to 10 children) and ages are mixed. Classes 8 to 10 go to the government high school.
- **Attendance:** every school day of 2026 on an approximate Karnataka calendar. The only absence reasons are Unwell (fever, cold and cough) and Doctor's appointment.
- **Health:** 3 children with a disability (Down syndrome ×2, hearing impairment), each with a next consultation date.
- **Store:** 52 items, including a new Household category.
- **Activities:** 6, with their members.
- **Schema:** new columns `health_records.next_consultation` and `consultation_note`, the Household category, and new tables `activities`, `activity_members` and `reminders`. `db/import.ts` loads the new files.
- Joel has not reviewed this yet.

**How it was checked**
- The generator checks itself: it stops if any child other than the planted ones would trigger a rule.
- `npm run db:reset` gives exactly 4 alerts. `npm test`: 70 passing.

**Next**
- Joel: read the generator's planted section and the holiday list, and check the holidays against the real school calendar.


### 2026-11-15: Records, health data and team assignment

**Who did this:** Claude (the AI coding assistant), asked by Adhira Praveen. Joel Thomas Mario should read the change and add their own entry when they have.

**What was done**
- Replaced the generated seed with record files in `data/records/` (staff, children, health records, attendance, stock items and entries, health cases, lists), and an importer `db/import.ts` with a CSV reader `lib/csv.ts`. `npm run db:reset` now reloads from these files.
- 47 children in Classes 1 to 7 with everyday Bengaluru names, admission numbers (GLT/year/number), all at Government Higher Primary School (Main), Hosakote.
- New `health_records` table: one yearly check-up record per child, in four groups (22 healthy, 12 minor issues, 7 frequent illness, 6 ongoing condition). Absences match each child's health record.
- Staff renamed: Sunitha Prakash (manager, `sunitha`) and Manjunatha B (warden, `manjunatha`).

**How it was checked**
- `npm test`: 50 passing. Lint, type check and build clean.
- The full presentation flow in a browser: 32 of 32 checks passed. Screenshots for the viva are in `docs/screenshots/`.


### 2026-11-15: Names and school made true to the home

**Who did this:** Claude (the AI coding assistant), asked by the project
owner. No team member was involved.

**What was done**
- Replaced all 40 children's names with everyday names of poor families in and around Bangalore (for example Yallappa H, Muniraju S, Shabana Banu, Murugan S, Selvi P), written as name and initial.
- The planted demo children are now Shivakumar N (asthma), Imran Pasha (fever case), Lakshmi K (low attendance) and Bhagya S (past skin infection). Their histories are unchanged.
- Every child now attends one school, Govt. Model Higher Primary School, Hoskote (`SCHOOL` in `db/seed.ts`), with a test for it. The school column was removed from the manager's children list, since it is the same for everyone; it still shows on each profile.

**How it was checked**
- `npm test`: 48 passing. The full presentation script passed in a browser.


### 2026-11-15: Realistic demo data

**Who did this:** Claude (the AI coding assistant), asked by the project owner
to make the demo data realistic and the app look like a finished product. No
team member was involved. The owner of this area should read the change and
note here that they have.

**What was done**
- Rewrote `db/seed.ts`: two staff accounts (Anita D'Souza, manager; Manjunath Gowda, warden), 40 invented children in Classes 5 to 8 with dorms, schools, birth dates and admission dates.
- 90 days of attendance with no school on Sundays and second Saturdays, ordinary absences capped so no child triggers a rule by accident, and a fever that went round two weeks ago.
- A store of 20 realistic items with an opening count, monthly purchases, donations (including near-expiry paracetamol) and regular issues to the kitchen, dorms, sick room and school. Balances end exactly at the planned values.
- History created by running the real rules on past dates: Arjun Naik's asthma case and Sinchana B's skin infection, both resolved with doctors' notes; Mohammed Irfan's fever case acknowledged and scheduled.
- Schema: `students` gained `school` and `admitted_on`; `stock_transactions` gained `note`.
- The seed is deterministic: the same date always produces the same data (tested).

**How it was checked**
- `npm test`: 47 passing. Lint, type check and build clean.
- The whole of VIVA_GUIDE.md followed in a browser twice in a row: 30 of 30 checks passed both times.


### 2026-11-15: Reset no longer logs people out

**Who did this:** Claude (the AI coding assistant), during a readiness check
asked for by the project owner. No team member was involved. The owner of this
area should read the change and tick it off here.

**What was done**
- Found while following VIVA_GUIDE.md in a browser: pressing "Reset demo data" on the laptop logged the warden's phone out, because the reset rebuilt every table, including `sessions`.
- `resetDb` in `lib/db.ts` now saves the current logins before the reset and puts them back afterwards, matched by username.
- Added `lib/db.test.ts`: after a reset the data is back to its start state and both logins still work.

**How it was checked**
- `npm test`: 44 passing. Lint, type check and build clean.
- The whole presentation script ran twice in a row in a browser, with resets between runs: 30 of 30 checks passed both times.


### 2026-11-15: Build record

**Who did this:** the whole app, including this area, was written in a single
session using Claude Code (an AI coding assistant), directed by the project
owner. No team member wrote this code by hand. The member who owns this area
is responsible for reading it, running it and being able to explain it, and
records that work in their own entries above.

**What was built in this area**

- Ten tables with keys, foreign keys and CHECK constraints (`db/schema.sql`)
- Trigger `stock_apply` that keeps each item's balance, and rejects a stock-out below zero
- View `attendance_30d` for per-child attendance percentage
- Unique index so the same alert cannot be active twice
- Seed data generated relative to today: 30 invented students, 60 days of attendance, 15 items, 2 logins, and four planted patterns (`db/seed.ts`)
- Automatic database creation on first run, and reset by command or button (`lib/db.ts`, `scripts/reset-db.ts`)

**How it was checked**

- Tests: a second attendance row for the same child and day is refused; an absence without a reason is refused; a stock-out larger than the balance is refused and the balance is unchanged; a second active alert with the same key is refused; the seed raises exactly the three expected warnings.
- Decision: SQLite instead of the PostgreSQL in the proposal (DECISIONS.md, D-011). Access by role is enforced in the server code, not inside the database.
