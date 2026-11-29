// Shared building blocks used by both the manager and the warden screens.
// Owner: F1 (manager screens and the shared look).
//
// Rules of the look (see docs/CONTRACTS.md, C6):
// - Surfaces are flat: a 1px line or one tone step, never a shadow at rest.
// - Colour means something: blue is data, red critical, amber warning, green fine.
//   The words always say it too.
// - Every layout works from a 360px phone to a wide monitor.

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { initials } from "@/lib/format";
import type { AlertStatus, CaseStatus, HealthStatus, Severity } from "@/lib/types";
import { CASE_STATUS_LABEL, HEALTH_STATUS_LABEL } from "@/lib/types";
import { IconChevronLeft } from "./icons";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

// --- Surfaces ----------------------------------------------------------------

export function Card({ children, className = "", ...rest }: ComponentProps<"section">) {
  return (
    <section className={cx("min-w-0 rounded-lg border border-line bg-surface", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle, action, id }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold leading-6 text-ink">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] leading-5 text-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/** A quiet link in a card header: "All alerts ›". */
export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-md px-1.5 py-1 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-ink">
      {children}
    </Link>
  );
}

export function PageHeader({
  title,
  subtitle,
  back,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <header className="mb-6">
      {back && (
        <Link href={back.href} className="-ml-1 mb-2 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[13px] font-medium text-muted hover:text-ink">
          <IconChevronLeft size={15} /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-8 tracking-[-0.01em] text-ink sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}

// --- Buttons -----------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", extra = ""): string {
  const base =
    "inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";
  const sizes: Record<ButtonSize, string> = {
    sm: "h-8 px-2.5 text-[13px]",
    md: "h-9 px-3.5 text-sm",
    lg: "h-12 px-5 text-[15px]",
  };
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-primary text-on-primary hover:opacity-90",
    secondary: "border border-control bg-surface text-ink hover:bg-raised",
    ghost: "text-muted hover:bg-raised hover:text-ink",
    danger: "border border-control bg-surface text-neg hover:bg-neg-bg",
  };
  return cx(base, sizes[size], variants[variant], extra);
}

export function ButtonLink({
  href,
  variant = "secondary",
  size = "md",
  className = "",
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

// --- Forms -------------------------------------------------------------------

export const inputClass =
  "block h-10 w-full min-w-0 rounded-md border border-control bg-surface px-3 text-[15px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/20 sm:text-sm aria-[invalid=true]:border-neg";

export const textareaClass =
  "block w-full min-w-0 rounded-md border border-control bg-surface px-3 py-2 text-[15px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/20 sm:text-sm";

export function Field({
  label,
  hint,
  error,
  optional,
  className = "",
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </span>
      {children}
      {error ? <span className="mt-1.5 block text-[13px] text-neg">{error}</span> : hint ? <span className="mt-1.5 block text-[13px] text-muted">{hint}</span> : null}
    </label>
  );
}

/** A message under a form: what happened, in words. */
export function Notice({ kind, children }: { kind: "ok" | "error" | "info"; children: ReactNode }) {
  const tone = { ok: "bg-pos-bg text-pos-ink", error: "bg-neg-bg text-neg-ink", info: "bg-accent-soft text-accent-ink" }[kind];
  return (
    <p role={kind === "error" ? "alert" : "status"} className={cx("rounded-md px-3 py-2.5 text-sm", tone)}>
      {children}
    </p>
  );
}

/** Two or more options side by side; one is chosen. */
export function segmentClass(selected: boolean): string {
  return cx(
    "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] px-3 text-[13px] font-medium transition-colors",
    selected ? "bg-surface text-ink shadow-[0_0_0_1px_var(--border)]" : "text-muted hover:text-ink",
  );
}
export const segmentTrack = "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md bg-raised p-0.5";

// --- People ------------------------------------------------------------------

/** Initials on a pale tint. The tint is fixed for each name. */
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" | "xl" }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const box = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-10 w-10 text-[13px]", xl: "h-14 w-14 text-lg" }[size];
  return (
    <span aria-hidden="true" className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", box, `av-${hash % 6}`)}>
      {initials(name)}
    </span>
  );
}

// --- Status --------------------------------------------------------------------

type Tone = "neutral" | "positive" | "negative" | "warning" | "info";

const TONES: Record<Tone, string> = {
  neutral: "bg-raised text-muted",
  positive: "bg-pos-bg text-pos-ink",
  negative: "bg-neg-bg text-neg-ink",
  warning: "bg-warn-bg text-warn-ink",
  info: "bg-accent-soft text-accent-ink",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex h-5 flex-none items-center whitespace-nowrap rounded px-1.5 text-xs font-medium", TONES[tone])}>{children}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return severity === "critical" ? <Badge tone="negative">Critical</Badge> : <Badge tone="warning">Warning</Badge>;
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === "open") return <Badge tone="info">New</Badge>;
  if (status === "acknowledged") return <Badge>Seen</Badge>;
  return <Badge tone="positive">Resolved</Badge>;
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const tone: Tone = status === "resolved" ? "positive" : status === "open" ? "negative" : status === "scheduled" ? "warning" : "info";
  return <Badge tone={tone}>{CASE_STATUS_LABEL[status]}</Badge>;
}

export function HealthBadge({ status }: { status: HealthStatus }) {
  const tone: Tone = { healthy: "positive", minor: "neutral", frequent: "warning", ongoing: "negative" }[status] as Tone;
  return <Badge tone={tone}>{HEALTH_STATUS_LABEL[status]}</Badge>;
}

/** A small dot for a list or legend. */
export function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={cx("inline-block h-2 w-2 shrink-0 rounded-full", className)} />;
}

// --- Figures -----------------------------------------------------------------

/** Headline figures in one container split by lines. Two columns on a phone. */
export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">{children}</div>
  );
}

export function Stat({
  label,
  value,
  unit,
  detail,
  href,
  tone,
}: {
  label: string;
  value: ReactNode;
  unit?: ReactNode;
  detail?: ReactNode;
  href?: string;
  tone?: "negative" | "warning";
}) {
  const body = (
    <>
      <p className="text-[13px] text-muted">{label}</p>
      <p className="num mt-1.5 flex items-baseline gap-1 text-[26px] font-medium leading-8 tracking-[-0.01em] text-ink sm:text-[28px]">
        <span className={tone === "negative" ? "text-neg" : tone === "warning" ? "text-warn" : undefined}>{value}</span>
        {unit && <span className="text-sm font-normal text-muted">{unit}</span>}
      </p>
      {detail && <div className="mt-1 text-[13px] leading-5 text-muted">{detail}</div>}
    </>
  );
  const cls = "block min-w-0 bg-surface px-4 py-4 sm:px-5";
  return href ? (
    <Link href={href} className={cx(cls, "transition-colors hover:bg-raised/60")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A bar at its true ratio. The fill is the data hue unless a status applies. */
export function Meter({ value, max, tone = "data", className = "" }: { value: number; max: number; tone?: "data" | "warning" | "muted"; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const fill = { data: "bg-accent", warning: "bg-warn", muted: "bg-faint" }[tone];
  return (
    <span className={cx("block h-1.5 overflow-hidden rounded-full bg-raised", className)} aria-hidden="true">
      <span className={cx("block h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
    </span>
  );
}

// --- Empty states --------------------------------------------------------------

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-4 py-8 text-center sm:px-5">
      <p className="text-sm text-muted">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export { amount, qty } from "@/lib/format";
