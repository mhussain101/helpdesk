import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Helpdesk</h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        One shared inbox for every email, form and chat your customers send.
      </p>
      <div className="flex gap-3">
        <Link href="/sign-up" className="rounded-md bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800">
          Create your helpdesk
        </Link>
        <Link href="/sign-in" className="rounded-md border border-zinc-300 px-5 py-2.5 font-medium dark:border-zinc-700">
          Sign in
        </Link>
      </div>
    </main>
  );
}
