import { Suspense } from "react";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { PropositionSettings } from "@/components/settings/proposition-settings";
import { SkillSettings } from "@/components/settings/skill-settings";
import { getPropositionRows } from "@/lib/data/propositions";
import { getItemRows } from "@/lib/data/skills";
import { text } from "@/lib/text";

export default function SettingsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-6 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.settings.title}</h1>
      <AppearanceSettings />
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Propositions />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Skills />
      </Suspense>
    </main>
  );
}

async function Propositions() {
  return <PropositionSettings rows={await getPropositionRows()} />;
}

async function Skills() {
  return <SkillSettings rows={await getItemRows()} />;
}
