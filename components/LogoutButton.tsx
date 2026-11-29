"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconLogout } from "./icons";

export function LogoutButton({ className = "", iconOnly = false }: { className?: string; iconOnly?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }
  return (
    <button type="button" onClick={logout} disabled={busy} className={className} title="Sign out" aria-label="Sign out">
      <IconLogout size={17} />
      {!iconOnly && <span>{busy ? "Signing out..." : "Sign out"}</span>}
    </button>
  );
}
