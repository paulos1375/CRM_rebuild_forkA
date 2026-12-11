import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StoredProfile } from "@/lib/data/akta";
import { AKTA_SECTIONS } from "@/lib/domain/akta";
import { describeSection } from "@/lib/domain/akta-view";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { AktaRemoveButton } from "./akta-remove-button";
import { ShowAllList } from "./show-all-list";

/**
 * The AKTA profile of a company, below its own fields (spec/13 rule 7): where the data comes from and when, and six
 * blocks that are read-only. A block akta.pro returned empty says "Not available". The card is the only place the
 * profile is shown, and removing it (rule 16) is not offered for an archived company.
 */
export function AktaCard({ companyId, profile, archived }: { companyId: number; profile: StoredProfile; archived: boolean }) {
  const t = text.akta.card;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{t.title}</CardTitle>
          <p className="text-sm text-muted-foreground">{t.source(formatDate(toAmsterdamDate(profile.fetchedAt)))}</p>
        </div>
        {!archived && <AktaRemoveButton companyId={companyId} />}
      </CardHeader>
      <CardContent className="grid items-start gap-6 lg:grid-cols-2">
        {AKTA_SECTIONS.map((section) => {
          const view = describeSection(section, profile.sections[section]);
          return (
            <section key={section} aria-labelledby={`akta-${section}`} className="space-y-3 rounded-lg border p-4">
              <h3 id={`akta-${section}`} className="font-semibold">
                {t.blocks[section]}
              </h3>
              {view.empty ? (
                <p className="text-sm text-muted-foreground">{t.notAvailable}</p>
              ) : (
                <>
                  {view.rows.length > 0 && (
                    <dl className="space-y-1.5 text-sm">
                      {view.rows.map((row) => (
                        <div key={row.label} className="grid grid-cols-[8rem_1fr] gap-2">
                          <dt className="text-muted-foreground">{row.label}</dt>
                          <dd className="break-words">
                            {row.url ? (
                              <a href={row.url} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">
                                {row.value}
                              </a>
                            ) : (
                              row.value
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {view.lists.map((list) => (
                    <ShowAllList key={list.label} label={list.label} items={list.items} />
                  ))}
                </>
              )}
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}
