import { text } from "@/lib/text";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">{text.home.title}</h1>
      <p className="mt-2 text-muted-foreground">{text.home.intro}</p>
    </main>
  );
}
