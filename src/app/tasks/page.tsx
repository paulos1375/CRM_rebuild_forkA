import { RememberList } from "@/components/remember-list";
import { Suspense } from "react";
import { MyTaskLine } from "@/components/process/my-task-line";
import { UserFilter } from "@/components/process/user-filter";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { groupMyTasks, recentlyDone, type MyTaskRow } from "@/lib/domain/process-views";
import { getMyTaskRows } from "@/lib/data/process-lists";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function MyTasksPage({ searchParams }: PageProps<"/tasks">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.process.myTasks.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.process.myTasks.loading}</p>}>
        <MyTasks searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function MyTasks({ searchParams }: { searchParams: PageProps<"/tasks">["searchParams"] }) {
  const [params, users] = await Promise.all([searchParams, getUsers()]);
  const current = await getCurrentUser(users);
  const asked = Number(Array.isArray(params.user) ? params.user[0] : params.user);
  const selected = users.find((u) => u.id === asked)?.id ?? current.id;
  const today = todayInAmsterdam();
  const t = text.process.myTasks;

  const rows = await getMyTaskRows(selected, today);
  const groups = groupMyTasks(rows, today);
  const recent = recentlyDone(rows, today);
  const sections: [keyof typeof groups, MyTaskRow[]][] = [
    ["overdue", groups.overdue],
    ["dueToday", groups.dueToday],
    ["thisWeek", groups.thisWeek],
    ["later", groups.later],
  ];
  const noOpen = sections.every(([, list]) => list.length === 0);

  return (
    <>
      <RememberList list="tasks" userId={current.id} />
      <UserFilter users={users.map((u) => ({ id: u.id, name: u.name }))} selected={selected} currentUserId={current.id} />
      {noOpen ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{t.empty}</p>
        </div>
      ) : (
        sections
          .filter(([, list]) => list.length > 0)
          .map(([key, list]) => (
            <section key={key} aria-labelledby={`group-${key}`} className="space-y-2">
              <h2 id={`group-${key}`} className="text-sm font-semibold">
                {t.groups[key]} <span className="font-normal text-muted-foreground">({list.length})</span>
              </h2>
              <ul className="divide-y rounded-lg border">
                {list.map((task) => (
                  <MyTaskLine key={task.id} task={task} today={today} />
                ))}
              </ul>
            </section>
          ))
      )}
      <section aria-labelledby="group-recent" className="space-y-2">
        <h2 id="group-recent" className="text-sm font-semibold">
          {t.recentTitle}
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.recentEmpty}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {recent.map((task) => (
              <MyTaskLine key={task.id} task={task} today={today} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
