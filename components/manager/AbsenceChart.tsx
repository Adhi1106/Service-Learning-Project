import { formatDate } from "@/lib/dates";
import type { DayPoint } from "@/lib/queries";

/** Columns: how many children were absent on each recorded school day.
 *  Plain HTML and CSS, no chart library (D-012). */
export function AbsenceChart({ days }: { days: DayPoint[] }) {
  if (days.length === 0) return <p className="py-10 text-center text-sm text-muted">No attendance recorded in the last 30 days.</p>;

  const absentOf = (d: DayPoint) => d.total - d.present;
  const peak = Math.max(...days.map(absentOf));
  // A day is marked when 10% or more of the children were absent.
  const high = Math.max(3, Math.ceil(Math.max(...days.map((d) => d.total)) * 0.1));
  // Round, even steps with the top tick above the highest day.
  const step = peak <= 4 ? 1 : peak <= 8 ? 2 : peak <= 20 ? 5 : 10;
  const top = Math.max(step * 4, Math.ceil((peak + 1) / step) * step);
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => top - i * step).filter((t, i, all) => all.length <= 6 || t % (step * 2) === 0);
  const avgPct = Math.round((10 * days.reduce((s, d) => s + d.pct, 0)) / days.length) / 10;
  const highDays = days.filter((d) => absentOf(d) >= high).length;
  // About five date labels, on one step.
  const labelEvery = Math.max(1, Math.ceil(days.length / 5));

  return (
    <div>
      <p className="mb-4 flex flex-wrap items-baseline gap-x-2">
        <span className="num text-2xl font-medium tracking-[-0.01em]">{avgPct}%</span>
        <span className="text-[13px] text-muted">average attendance over {days.length} school days</span>
      </p>
      <div className="flex gap-2">
        <div className="relative h-44 w-6 shrink-0 text-right text-[11px] text-muted" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="num absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - t / top) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44" aria-hidden="true">
            {ticks.map((t) => (
              <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-control" : "border-rule"}`} style={{ top: `${(1 - t / top) * 100}%` }} />
            ))}
          </div>
          <div
            className="relative flex h-44 items-end gap-[2px] sm:gap-[3px]"
            role="img"
            aria-label={`Children absent on each of the last ${days.length} school days. Highest ${peak}. ${highDays} days with ${high} or more absent.`}
          >
            {days.map((d) => {
              const absent = absentOf(d);
              return (
                <div key={d.date} className="group relative flex h-full flex-1 items-end">
                  <div
                    className={`w-full rounded-t-[2px] transition-opacity group-hover:opacity-80 ${absent >= high ? "bg-warn" : "bg-accent"}`}
                    style={{ height: `${(absent / top) * 100}%`, minHeight: absent ? 2 : 0 }}
                  />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded bg-primary px-2 py-1 text-xs text-on-primary group-hover:block">
                    {formatDate(d.date)}: {absent} absent of {d.total}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="relative mt-2 h-4 text-[11px] text-muted" aria-hidden="true">
            {days.map((d, i) =>
              i % labelEvery === 0 ? (
                <span
                  key={d.date}
                  className="absolute whitespace-nowrap"
                  style={i === 0 ? { left: 0 } : { left: `${((i + 0.5) / days.length) * 100}%`, transform: "translateX(-50%)" }}
                >
                  {formatDate(d.date).slice(0, -5)}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 pl-8 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-accent" aria-hidden="true" /> Children absent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-warn" aria-hidden="true" /> {high} or more absent
        </span>
      </p>
    </div>
  );
}
