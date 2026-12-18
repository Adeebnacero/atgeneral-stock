import Image from "next/image";
import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-8">
        <div className="mb-8 flex items-center gap-3">
          <Image src="/logo.png" alt="" width={44} height={44} priority />
          <div className="flex flex-col">
            <span className="font-display text-base font-bold tracking-[0.08em] text-strong">ATGENERAL</span>
            <span className="text-xs text-faint">Stock management</span>
          </div>
        </div>
        <h1 className="mb-1 font-display text-2xl font-bold text-strong">Sign in</h1>
        <p className="mb-6 text-sm text-faint">Use the account set up for you in Supabase.</p>
        <LoginForm next={next} />
      </div>
    </main>
  );
}
