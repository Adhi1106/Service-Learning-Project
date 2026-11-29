"use client";

import { useRouter } from "next/navigation";
import { cx, inputClass } from "@/components/ui";

/** Choose which day's attendance to view. Reloads the page for that day. */
export function DayPicker({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-[13px] text-muted">
      Day
      <input
        type="date"
        max={today}
        value={date}
        onChange={(e) => e.target.value && router.push(e.target.value === today ? "/manager/attendance" : `/manager/attendance?date=${e.target.value}`)}
        className={cx(inputClass, "h-9 w-auto")}
      />
    </label>
  );
}
