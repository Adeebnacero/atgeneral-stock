import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="font-display text-3xl font-bold text-strong">Page not found</h1>
      <Link href="/" className="text-acct underline underline-offset-4">Back to the dashboard</Link>
    </main>
  );
}
