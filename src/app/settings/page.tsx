import { Suspense } from "react";
import { PropositionSettings } from "@/components/settings/proposition-settings";
import { EmployeeSettings } from "@/components/settings/employee-settings";
import { SkillSettings } from "@/components/settings/skill-settings";
import { getPropositionRows } from "@/lib/data/propositions";
import { getEmployeeRows, getItemRows } from "@/lib/data/skills";
import { text } from "@/lib/text";

export default function SettingsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-6 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.settings.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Propositions />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Skills />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.settings.loading}</p>}>
        <Employees />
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

async function Employees() {
  const [employees, items] = await Promise.all([getEmployeeRows(), getItemRows()]);
  return <EmployeeSettings employees={employees} items={items} />;
}
