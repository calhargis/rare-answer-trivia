import { SITE } from "@/lib/site";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-bold">{SITE.name}</h1>
      <p>{SITE.tagline}</p>
      <p className="text-sm opacity-70">
        Hello. The first games are on the way.
      </p>
    </main>
  );
}
