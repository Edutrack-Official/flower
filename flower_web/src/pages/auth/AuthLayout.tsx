import type { ReactNode } from "react";
import { Logo, LogoMark } from "@/components/layout/Logo";

/**
 * LendBook's sign-in frame: a brand panel on wide screens, and on a phone just
 * the mark above the form card so the form starts within the first screen.
 */
export function AuthLayout({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[42%_58%]">
      <aside className="relative hidden lg:flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-background via-primary-fixed/25 to-primary-fixed/60 px-6 lg:min-h-screen">
        <span aria-hidden className="pointer-events-none absolute -right-40 -top-44 h-[29rem] w-[29rem] rounded-full bg-primary/[0.055]" />
        <span aria-hidden className="pointer-events-none absolute -bottom-64 -right-28 h-[32rem] w-[32rem] rounded-full bg-primary/[0.08]" />
        <div className="relative flex flex-col items-center text-center">
          <LogoMark size={120} className="rounded-3xl shadow-drawer" />
          <span className="mt-8 text-5xl font-extrabold tracking-tight text-on-surface">BPPS Flower App</span>
          <span className="mt-4 text-sm font-medium uppercase tracking-[0.35em] text-on-surface-variant">
            Buy&nbsp;·&nbsp;Sell&nbsp;·&nbsp;Settle
          </span>
          <p className="mt-8 max-w-sm text-body-main text-on-surface-variant">
            Orders, purchases, payments and dues for your flower trade — every bundle and every rupee in one book.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center border-b border-outline-variant px-5 h-16 lg:hidden">
          <Logo size={32} />
        </div>
        <div className="flex flex-1 items-start sm:items-center justify-center px-4 py-6 sm:px-8 lg:px-[7%]">
          <div className={wide ? "w-full max-w-[36rem]" : "w-full max-w-[30rem]"}>{children}</div>
        </div>
      </main>
    </div>
  );
}

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-card sm:p-8">
      {children}
    </div>
  );
}
