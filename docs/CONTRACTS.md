# Contracts between the five areas

The exact shapes each area relies on: the tables, who may do what, the
endpoints, the rules, and what the screens send. This describes the code as it
is built. If you change one of these, update this file in the same commit and
tell the areas that use it ([TEAM_RULES.md](../TEAM_RULES.md), rule 5).

| # | Contract | Owner | Used by |
|---|---|---|---|
| [C1](#c1-database-tables-d) | Database tables | D | Everyone |
| [C2](#c2-access-b1-d) | Who can read and write what | B1, D | Everyone |
| [C3](#c3-api-endpoints-b1) | API endpoints | B1 | F1, F2 |
| [C4](#c4-rules-and-alert-format-b2) | Rules and alert format | B2 | B1, F1, D |
| [C5](#c5-what-the-warden-screens-send-f2) | What the warden screens send | F2 | B1, D |
| [C6](#c6-shared-components-f1) | Shared components | F1 | F2 |

## C1: Database tables (D)

Defined in `db/schema.sql`. SQLite, stored in `data/caretrack.db` (not in git), loaded from the CSV files in `data/records/` by `db/import.ts`.

| Table | Columns | Notes |
|---|---|---|
| `users` | id, username, name, password_hash, role | role is `manager` or `warden`; username is unique |
| `sessions` | token, user_id, expires_at | One row per login; lasts 12 hours |
| `students` | id, admission_no, name, gender, dob, class_name, room, school, admitted_on, care_needs | admission_no is unique, e.g. GLT/2021/068; | room is the dorm, e.g. "Boys' Dorm 1" |
| `health_records` | student_id, blood_group, height_cm, weight_kg, last_checkup, status, conditions, allergies, medication, remarks, next_consultation, consultation_note | One per child. status is `healthy`, `minor`, `frequent` or `ongoing`. `next_consultation` (a date or null) and `consultation_note` are for children who see a specialist regularly. Manager only |
| `absence_reasons` | id, name, is_medical | Medical, Family visit, Festival or function, Other |
| `illnesses` | id, name | Fever, Cold and cough, Throat infection, Stomach upset, Asthma, Ear infection, Eye infection, Skin infection, Dental problem, Injury |
| `attendance` | id, student_id, date, status, reason_id, illness_id, entered_by | **Unique (student_id, date).** status is `present` or `absent`. An absent row must have a reason; a present row must not |
| `inventory_items` | id, name, category, unit, min_level, balance | **balance ≥ 0.** category is Food, Medicine, Hygiene, Household or Stationery |
| `stock_transactions` | id, item_id, type, quantity, date, expiry_date, note, entered_by | type is `in` or `out`; quantity > 0; note is optional ("Issued to kitchen", "Donation in kind") |
| `alerts` | id, rule, severity, student_id, item_id, message, dedupe_key, trigger_date, status, created_at, resolved_at | Exactly one of student_id and item_id is set. **Only one non-resolved alert per dedupe_key** |
| `health_cases` | id, student_id, illness_id, reason, status, notes, alert_id, created_at, updated_at | Either `illness_id` (Fever, Cold and cough) or a typed `reason` ("Sprained ankle"), never both |
| `activities` | id, name, kind, schedule, place, led_by, mandatory, purpose | kind is `Sport`, `Music`, `Art` or `Skill`; `mandatory` is 1 when the children in it must attend, and `purpose` says why |
| `activity_members` | activity_id, student_id, joined_on | One row per child per activity |
| `reminders` | id, for_date, message, created_by, created_at, done_at | A note from the manager to the warden; `done_at` is set when the warden ticks it off |

- **Trigger `stock_apply`:** after a row is added to `stock_transactions`, adds or subtracts the quantity from the item's balance. If the balance would go below zero, the entry is rejected.
- **View `attendance_30d`:** per student, days recorded, days present and the percentage, over the last 30 days including today.
- Dates are text in `YYYY-MM-DD` form. Timestamps are ISO 8601.

## C2: Access (B1, D)

Checked on the server for every page (`requireRole`) and every API route (`apiUser`), in `lib/auth.ts`.

| Data | Manager | Warden |
|---|---|---|
| Students: name, class, room, special care needs | read, add, edit | read |
| Student profile: attendance history, health record, health cases | read; edit the health record | none |
| Absence reasons, illnesses, item list | read | read |
| Attendance | read; send the warden a reminder | read and write for a class and a day (only the warden marks attendance) |
| Activities | read, add and remove children | none |
| Reminders | create | read, tick off |
| Stock entries | read, write | write; sees the current balance of the chosen item |
| Store items (name, category, unit, minimum level) | read, add, edit | read the list |
| Stock table, low and expiring status, one item's entries | read | none |
| Alerts | read, acknowledge, resolve | none |
| Health cases | read, update, open by hand | none |
| Dashboard | read | none |

A request with no login gets **401**. A logged-in user with the wrong role gets
**403** from an API route, or is redirected to their own home page.

SQLite has no per-user permissions, so access is enforced in the server code,
not inside the database. What the database does enforce is in C1.

## C3: API endpoints (B1)

All under `app/api/`. Requests and responses are JSON. Errors are
`{ "error": "message" }` with status 400 (bad input), 401, 403, 404 or 409.

| Method and path | Who | Body or query | Returns |
|---|---|---|---|
| `POST /api/auth/login` | Anyone | `{ username, password }` | `{ name, role, home }` and sets the session cookie |
| `POST /api/auth/logout` | Anyone | | `{ ok }` |
| `GET /api/lookups` | Both | | `{ classes, reasons, illnesses, items }` |
| `GET /api/students` | Both | `?class=` (optional) | `{ students }` |
| `POST /api/students` | Manager | `{ name, gender, dob, className, room, school, admittedOn, admissionNo?, health?: { bloodGroup, status, conditions?, allergies?, medication? } }` | 201 `{ id, admissionNo }` |
| `PATCH /api/students/:id` | Manager | any of `{ name, gender, dob, className, room, school, admittedOn, admissionNo }` | `{ id }` |
| `PUT /api/students/:id/health` | Manager | `{ bloodGroup, heightCm, weightKg, lastCheckup, status, conditions, allergies, medication, remarks }` | `{ studentId }` |
| `GET /api/attendance` | Both | `?class=&date=` | `{ date, class, alreadySaved, rows }` |
| `POST /api/attendance` | Warden | `{ date, class, entries: [{ studentId, status, reasonId?, illnessId? }] }` | `{ saved, present, absent }` |
| `GET /api/stock` | Manager | | `{ items }` |
| `POST /api/stock` | Both | `{ itemId, type, quantity, expiryDate?, note? }` | `{ item, unit, balance }` |
| `POST /api/items` | Manager | `{ name, category, unit, minLevel, openingBalance?, expiryDate? }` | 201 `{ id }` |
| `PATCH /api/items/:id` | Manager | any of `{ name, category, unit, minLevel }` | `{ id }` |
| `GET /api/alerts` | Manager | | `{ alerts }` |
| `PATCH /api/alerts/:id` | Manager | `{ status: "acknowledged" \| "resolved" }` | `{ id, status }` |
| `GET /api/cases` | Manager | | `{ cases }` |
| `POST /api/cases` | Manager | `{ studentId, illnessId, notes? }` | 201 `{ id }` |
| `PATCH /api/cases/:id` | Manager | `{ status?, notes? }` | `{ id, status }` |
| `DELETE /api/cases/:id` | Manager | | `{ id, deleted }` |
| `POST /api/activities/:id/members` | Manager | `{ studentId }` | `{ activityId, studentId }` (201) |
| `DELETE /api/activities/:id/members?student=` | Manager | | `{ activityId, studentId }` |
| `POST /api/reminders` | Manager | | `{ id, message }` (201). The server works out today's unmarked classes |
| `PATCH /api/reminders/:id` | Warden | | `{ id, done }` |

Rules the endpoints apply:

- `POST /api/attendance`: the date cannot be in the future; every student must belong to the class; an absence needs a reason; a medical absence needs an illness. Saving the same class and day again replaces the earlier rows. The student rules then run for each child.
- `POST /api/stock`: an expiry date cannot be in the past, and is only kept for stock in. A stock-out larger than the balance returns 409. The item rules then run.
- `PATCH /api/cases/:id`: status moves one step at a time, forward or back. Moving to `resolved` also resolves the alert that opened the case; moving back out of `resolved` reopens that alert unless the rule has raised a newer one.
- `POST /api/cases`: `{ studentId, illnessId?, reason?, notes? }`, with either an illness or a typed reason.
- `POST /api/students`: the date of birth must be in the past; the admission date cannot be in the future or before the birth date. With no admission number, the next one is given: `GLT/<admission year>/<highest number so far + 1>` (three digits). A used admission number returns 409. With no health details, a blank health record is created (blood group "Not known", status `healthy`). Blood group is one of A+, A-, B+, B-, AB+, AB-, O+, O-, Not known.
- `PATCH /api/students/:id`: the same checks, on the fields sent. 404 for an unknown child.
- `PUT /api/students/:id/health`: creates or replaces the record. Height 30-220 cm, weight 5-150 kg, either may be null; the check-up date cannot be in the future.
- `POST /api/cases`: opens a case by hand (an injury, a doctor's referral) with no alert linked. 409 if the child already has an unresolved case for that illness; 404 for an unknown child or illness.
- `POST /api/items`: the name must be new (ignoring case), else 409. An opening stock above zero is recorded as a stock-in entry with the note "Opening balance", so the trigger sets the balance. The item rules then run, so a new item below its minimum raises a low-stock alert at once.
- `PATCH /api/items/:id`: the same name check; the item rules run again, so raising the minimum level can raise a low-stock alert.
- The write logic for these endpoints is in `lib/mutations.ts` (tested in `lib/mutations.test.ts`); their input checks are in `lib/schemas.ts`.
- The warden's responses never contain alerts.

## C4: Rules and alert format (B2)

Thresholds are constants at the top of `lib/rules/rules.ts`. "30 days" means
today and the 29 days before it.

| Rule | `rule` value | Fires when | Severity | Also does |
|---|---|---|---|---|
| Repeated medical absence | `repeated_illness` | 3 or more absences with the same illness in 30 days | critical | Opens a health case, unless one is already open for that child and illness |
| Low attendance | `low_attendance` | Below 85% over 30 days (only once 10 or more days are recorded), **or** the latest 3 recorded school days are all absences | warning | |
| Low stock | `low_stock` | Balance is below the item's minimum level | warning | |
| Expiring stock | `expiring_stock` | Stock remains and the newest delivery expires in 30 days or fewer | warning | |

Exactly at the limit: 3 absences fires; 85% does not; a balance equal to the
minimum is not low; expiry in exactly 30 days fires.

**When they run:** after every attendance save (for each child in it) and after
every stock entry (for that item). Also once over everything when the database
is loaded from `data/records/`.

**No duplicates:**

| Alert | `dedupe_key` | Not raised again while... |
|---|---|---|
| Repeated illness | `illness:<student>:<illness>` | one is active, or there has been no new absence for that illness since the last one was raised |
| Low attendance | `attendance:<student>` | one is active, or one was resolved in the last 7 days |
| Low stock | `stock:<item>` | one is active, or one was resolved in the last 7 days |
| Expiring stock | `expiry:<item>` | one is active, or one was resolved in the last 7 days |

"Active" means status `open` or `acknowledged`.

**Statuses**

- Alert: `open` → `acknowledged` → `resolved` (may go straight from open to resolved).
- Health case: `open` → `scheduled` → `under_treatment` → `resolved`, one step at a time.

**Wording:** an alert message states what happened and the numbers behind it.
It never describes or judges a child.

## C5: What the warden screens send (F2)

**Attendance** (`components/warden/AttendanceForm.tsx`) sends the whole class at once:

```json
{
  "date": "2026-11-15",
  "class": "Class 6",
  "entries": [
    { "studentId": 1, "status": "absent", "reasonId": 1, "illnessId": 1 },
    { "studentId": 2, "status": "present", "reasonId": null, "illnessId": null }
  ]
}
```

The form will not send until every absent child has a reason, and an illness
when the reason is medical. `illnessId` is sent as null for non-medical reasons.

**Stock** (`components/warden/StockForm.tsx`):

```json
{ "itemId": 1, "type": "out", "quantity": 5, "expiryDate": null, "note": "Issued to kitchen" }
```

`expiryDate` is only sent for `"type": "in"`, and is optional. `note` is
optional, up to 120 characters.

## C6: Shared components (F1)

- `components/ui.tsx`:
  - Surfaces: `Card`, `CardHeader`, `HeaderLink`, `PageHeader` (title, subline, back link, actions).
  - Buttons: `buttonClass`, `ButtonLink` (primary, secondary, ghost, danger).
  - Forms: `Field`, `inputClass`, `textareaClass`, `Notice`, `segmentClass` / `segmentTrack`.
  - Status: `Badge`, `SeverityBadge`, `AlertStatusBadge`, `CaseStatusBadge`, `HealthBadge`, `Dot`.
  - Figures and people: `StatStrip`, `Stat`, `Meter`, `Avatar`, `Empty`.
- `components/AppShell.tsx`: the frame for both roles. On a laptop it is a sidebar. On phones and tablets it is a top bar with a menu sheet, plus bottom tabs for the warden.
- Navigation pieces: `components/NavLinks.tsx` (`NavList`, `TabBar`), `components/MobileMenu.tsx` and `components/ThemeSwitch.tsx`.
- Other files: line icons are in `components/icons.tsx`. Quantity and name formatting (`amount`, `initials`) is in `lib/format.ts`.
- There is no logo. The product is named in text.

**Theme.** Colours are tokens in `app/globals.css`, defined for light and dark.
Use the Tailwind names (`bg-ground`, `bg-surface`, `bg-raised`, `text-ink`,
`text-muted`, `border-line`, `bg-accent`, `text-neg`, `bg-warn-bg`...), never raw
colours. The theme (Auto, Light or Dark) is saved in the `theme` cookie and read
on the server, so the page never flashes the wrong colours.

**Colours.**
- The chrome is neutral ink on a warm paper ground.
- Blue (`accent`) is data: the absence columns, attendance squares and meters.
- Red is critical, amber is a warning and green is fine.
- The primary button is near-black.
- Colour is never the only signal: the text always says it too.

**Layout.** Every screen works from 360px to a wide monitor ([TEAM_RULES.md](../TEAM_RULES.md), rule 11).
- On a laptop, blocks sit side by side.
- Below 768px, tables become two-line rows.
- Touch targets on phones are at least 44px tall.

## Change log

| Date | Contract | What changed | Changed by | Team told |
|---|---|---|---|---|
| 2026-11-21 | C2, C3 | Manager can add and edit children, edit health records, open health cases by hand, and add and edit store items. New endpoints: `POST /api/students`, `PATCH /api/students/:id`, `PUT /api/students/:id/health`, `POST /api/cases`, `POST /api/items`, `PATCH /api/items/:id`. No table changed. | AI coding assistant, for Adhira | Not yet |
| 2026-11-29 | C1, C2, C3 | `students.care_needs` (day-to-day care for a child with a disability; the warden can read it) and the absence reason "Special care", which `POST /api/attendance` accepts only for children with care needs. | AI coding assistant, for Adhira | Not yet |
| 2026-11-29 | C1, C2, C3 | Records rebuilt for the whole of 2026 by `scripts/generate-records.ts`. Two absence reasons (Unwell, Doctor's appointment) and two illnesses (Fever, Cold and cough). New: `health_records.next_consultation` and `consultation_note`, the Household category, `activities`, `activity_members` and `reminders`. Saving attendance is warden-only; the manager views it and sends reminders. | AI coding assistant, for Adhira | Not yet |
| 2026-11-21 | C6 | New look: theme tokens with light and dark mode, `AppShell`, new pieces in `ui.tsx` (`PageHeader`, `Stat`/`StatStrip`, `Field`, `buttonClass`...). `PageTitle`, `StatCard` and `Brand.tsx` (the logo) removed. `AttendanceForm` and `StockForm` now take extra props so the manager can reuse them. | AI coding assistant, for Adhira | Not yet |
