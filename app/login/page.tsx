import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser, homeFor } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getUser();
  if (user) redirect(homeFor(user.role));

  return (
    <main className="flex min-h-dvh flex-col px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-6 sm:px-8">
      <p className="text-[15px] font-semibold tracking-[-0.01em]">CareTrack</p>

      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[380px]">
          <h1 className="text-2xl font-semibold leading-8 tracking-[-0.01em]">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Attendance, health and stores for Grace and Light Trust, Hoskote.</p>
          <LoginForm />
        </div>
      </div>

      <p className="text-center text-[13px] text-muted">Forgotten your password? Ask the trust office to reset it.</p>
    </main>
  );
}
