// The board view (spec/03): one column per stage, with a count and a total.
// Pure functions, so the rules can be tested without a database or a screen.
import {
  compareDefault,
  filterRows,
  type ListFilters,
  type OpportunityListRow,
} from "./opportunity-list";
import { STAGES, type IsoDate, type Stage } from "./domain/types";
import { isOpen } from "./domain/derived";

export interface Quarter {
  start: IsoDate;
  end: IsoDate;
  quarter: 1 | 2 | 3 | 4;
  year: number;
}

/** The calendar quarter that contains `today` (an Amsterdam date). */
export function currentQuarter(today: IsoDate): Quarter {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const quarter = (Math.floor((month - 1) / 3) + 1) as Quarter["quarter"];
  const firstMonth = (quarter - 1) * 3 + 1;
  const lastMonth = firstMonth + 2;
  const lastDay = lastMonth === 6 || lastMonth === 9 ? 30 : 31; // March and December have 31 days
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    start: `${year}-${pad(firstMonth)}-01`,
    end: `${year}-${pad(lastMonth)}-${lastDay}`,
    quarter,
    year,
  };
}

export interface BoardColumn {
  stage: Stage;
  rows: OpportunityListRow[];
  count: number;
  /** Sum of the deal values. Opportunities without a value add nothing. */
  total: number;
  withoutValue: number;
}

/**
 * The columns of the board. The list's filters apply, except the stage filter,
 * because every stage has a column. Won and Lost only show opportunities closed in
 * the current quarter. Each column follows the default order of the list.
 */
export function buildBoard(rows: OpportunityListRow[], filters: ListFilters, today: IsoDate): BoardColumn[] {
  const { start, end } = currentQuarter(today);
  const filtered = filterRows(rows, { ...filters, stage: null }, today);

  return STAGES.map((stage) => {
    const inColumn = filtered
      .filter((r) => r.stage === stage)
      .filter((r) => isOpen(stage) || (r.closed_date !== null && r.closed_date >= start && r.closed_date <= end))
      .sort(compareDefault);

    return {
      stage,
      rows: inColumn,
      count: inColumn.length,
      total: inColumn.reduce((sum, r) => sum + (r.deal_value ?? 0), 0),
      withoutValue: inColumn.filter((r) => r.deal_value === null).length,
    };
  });
}
