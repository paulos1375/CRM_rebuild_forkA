import { Suspense } from "react";
import { PropositionSettings } from "@/components/settings/proposition-settings";
import { getPropositionRows } from "@/lib/data/propositions";
import { text } from "@/lib/text";

export default function SettingsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-6 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.settings.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Propositions />
      </Suspense>
    </main>
  );
}

async function Propositions() {
  return <PropositionSettings rows={await getPropositionRows()} />;
}
