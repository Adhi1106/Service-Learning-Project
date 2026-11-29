"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { IconChevronRight, IconSearch } from "@/components/icons";
import { Avatar, Badge, Card, Empty, HealthBadge, Meter, cx, inputClass } from "@/components/ui";
import { HEALTH_STATUS_LABEL, type HealthStatus, type Student } from "@/lib/types";

type Row = Student & { pct: number | null; health: HealthStatus | null };

/** The children list: search, class and health filters; a table on a laptop, two-line rows on a phone. */
export function StudentsTable({ students, classes, minPct }: { students: Row[]; classes: string[]; minPct: number }) {
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState("");
  const [health, setHealth] = useState("");
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      students.filter(
        (s) =>
          (!cls || s.class_name === cls) &&
          (!health || (health === "low" ? s.pct !== null && s.pct < minPct : health === "care" ? s.care_needs !== "" : s.health === health)) &&
          (!q || s.name.toLowerCase().includes(q) || s.admission_no.toLowerCase().includes(q)),
      ),
    [students, cls, health, q, minPct],
  );
  const filtered = cls || health || q;

  return (
    <>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_200px]">
        <label className="relative block">
          <span className="sr-only">Search by name or admission number</span>
          <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or admission no." className={cx(inputClass, "pl-9")} />
        </label>
        <div className="grid grid-cols-2 gap-2 sm:contents">
          <label>
            <span className="sr-only">Class</span>
            <select value={cls} onChange={(e) => setCls(e.target.value)} className={inputClass}>
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Health and attendance</span>
            <select value={health} onChange={(e) => setHealth(e.target.value)} className={inputClass}>
              <option value="">Any health group</option>
              {(Object.keys(HEALTH_STATUS_LABEL) as HealthStatus[]).map((h) => (
                <option key={h} value={h}>
                  {HEALTH_STATUS_LABEL[h]}
                </option>
              ))}
              <option value="low">Attendance below {minPct}%</option>
              <option value="care">Needs special care</option>
            </select>
          </label>
        </div>
      </div>

      <Card>
        <p className="num border-b border-rule px-4 py-2.5 text-[13px] text-muted sm:px-5">
          {filtered ? `${shown.length} of ${students.length} children` : `${students.length} children`}
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCls("");
                setHealth("");
              }}
              className="ml-2 font-medium text-ink hover:underline"
            >
              Clear filters
            </button>
          )}
        </p>
        {shown.length === 0 ? (
          <Empty>No children match these filters.</Empty>
        ) : (
          <>
            {/* Phone: two-line rows. */}
            <ul className="divide-y divide-rule md:hidden">
              {shown.map((s) => (
                <li key={s.id}>
                  <Link href={`/manager/students/${s.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-raised">
                    <Avatar name={s.name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium">{s.name}</span>
                          {s.care_needs && <Badge tone="info">Special care</Badge>}
                        </span>
                        <span className={cx("num shrink-0 text-sm", s.pct !== null && s.pct < minPct ? "font-medium text-warn" : "text-muted")}>
                          {s.pct === null ? "–" : `${s.pct}%`}
                        </span>
                      </p>
                      <p className="mt-0.5 flex items-center justify-between gap-2 text-[13px] text-muted">
                        <span className="truncate">
                          {s.class_name} · {s.room}
                        </span>
                        {s.health && s.health !== "healthy" && <HealthBadge status={s.health} />}
                      </p>
                    </div>
                    <IconChevronRight size={16} className="shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Tablet and laptop: a table. */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="text-[13px] text-muted">
                <tr className="border-b border-line">
                  <th className="py-2.5 pl-5 pr-3 font-normal">Name</th>
                  <th className="px-3 py-2.5 font-normal">Class</th>
                  <th className="hidden px-3 py-2.5 font-normal lg:table-cell">Dorm</th>
                  <th className="px-3 py-2.5 font-normal">Health</th>
                  <th className="py-2.5 pl-3 pr-5 text-right font-normal">Attendance, 30 days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((s) => (
                  <tr key={s.id} className="group relative transition-colors hover:bg-raised/60">
                    <td className="py-2 pl-5 pr-3">
                      <Link href={`/manager/students/${s.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                        <Avatar name={s.name} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-medium">{s.name}</span>
                            {s.care_needs && <Badge tone="info">Special care</Badge>}
                          </span>
                          <span className="block text-xs text-muted">{s.admission_no}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-muted">
                      {s.class_name}
                      <span className="block text-xs lg:hidden">{s.room}</span>
                    </td>
                    <td className="hidden px-3 py-2 text-muted lg:table-cell">{s.room}</td>
                    <td className="px-3 py-2">{s.health ? <HealthBadge status={s.health} /> : <span className="text-muted">–</span>}</td>
                    <td className="py-2 pl-3 pr-5">
                      {s.pct === null ? (
                        <span className="block text-right text-muted">–</span>
                      ) : (
                        <div className="flex items-center justify-end gap-3">
                          <Meter value={s.pct} max={100} tone={s.pct < minPct ? "warning" : "muted"} className="w-20 lg:w-28" />
                          <span className={cx("num w-12 text-right", s.pct < minPct && "font-medium text-warn")}>{s.pct}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </>
  );
}
