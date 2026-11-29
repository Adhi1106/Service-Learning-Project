import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">Page not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">This page does not exist, or the child or item was removed.</p>
      <Link href="/" className={buttonClass("primary", "md", "mt-6")}>
        Go to the home screen
      </Link>
    </main>
  );
}
