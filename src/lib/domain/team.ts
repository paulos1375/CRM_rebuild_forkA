// The team of a project (spec/14 rules 6 and 7): the employees picked on its role needs. Pure functions.

export interface TeamMember {
  id: number;
  name: string;
  active: boolean;
  /** The key of the stored picture, or null when the employee has none. */
  pictureKey: string | null;
}

/** The most thumbnails the team strip shows before it turns the rest into "+N". */
export const TEAM_STRIP_MAX = 8;

/**
 * The distinct employees picked on the role needs, in the order of the first role need they fill. A role need
 * without an employee adds nobody, and an employee on several role needs counts once.
 */
export function teamOf(needs: readonly { employee: TeamMember | null }[]): TeamMember[] {
  const seen = new Set<number>();
  const team: TeamMember[] = [];
  for (const need of needs) {
    if (need.employee && !seen.has(need.employee.id)) {
      seen.add(need.employee.id);
      team.push(need.employee);
    }
  }
  return team;
}

/** What the strip shows: the first thumbnails, and how many more there are. */
export function teamStrip(team: readonly TeamMember[], max: number = TEAM_STRIP_MAX): { shown: TeamMember[]; more: number } {
  return { shown: team.slice(0, max), more: Math.max(0, team.length - max) };
}
