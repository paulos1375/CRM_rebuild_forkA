"use client";

import { useEffect, useState } from "react";
import { listIndustriesAction } from "@/app/companies/industry-actions";

/** The id the industry fields point their `list` at. */
export const INDUSTRY_LIST_ID = "industry-options";

/**
 * The Industry list as suggestions for an industry field (spec/13 rule 9): the field is a text box that suggests the
 * industries of the list while the user types, and an industry that is not in the list is added when the company is saved.
 * It is loaded when the field appears, so a form does not need the list handed to it.
 */
export function IndustryOptions() {
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    listIndustriesAction()
      .then((list) => live && setLabels(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <datalist id={INDUSTRY_LIST_ID}>
      {labels.map((label) => (
        <option key={label} value={label} />
      ))}
    </datalist>
  );
}
