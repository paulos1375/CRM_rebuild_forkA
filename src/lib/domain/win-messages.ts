// The prefilled messages of the two win communication tasks (spec/08, Win communication messages).
// The application sends nothing: it offers text to copy. Pure functions.
import { formatDate, formatEuro } from "../format";
import { text } from "../text";
import type { ContactRole, IsoDate } from "./types";

export type MessageKind = "internal" | "external";

/** The template tasks that offer a message, by template key. */
const KIND_BY_TASK: Record<string, MessageKind> = { announce_win: "internal", communicate_win: "external" };

export function messageKindOf(templateKey: string | null): MessageKind | null {
  return (templateKey && KIND_BY_TASK[templateKey]) || null;
}

export interface WinMessageData {
  company: string;
  opportunity: string;
  dealValue: number | null;
  owner: string;
  contacts: { name: string; role: ContactRole; email: string | null }[];
  expectedCloseDate: IsoDate | null;
}

export interface WinMessage {
  subject: string;
  body: string;
  /** Email addresses of the linked decision makers, for the external message. */
  recipients: string[];
}

/** A field with no value is left out together with its sentence. */
export function buildWinMessage(kind: MessageKind, data: WinMessageData): WinMessage {
  if (kind === "external") {
    return {
      subject: `Thank you, ${data.company}`,
      body: `Thank you for choosing us for ${data.opportunity}. We are looking forward to working with you. Next, we will agree the dates and the team with you, and plan the kickoff.`,
      recipients: data.contacts.filter((c) => c.role === "decision_maker" && c.email).map((c) => c.email!),
    };
  }
  const value = data.dealValue === null ? "" : ` with a value of ${formatEuro(data.dealValue)}`;
  const sentences = [`Good news: ${data.company} has chosen us for ${data.opportunity}${value}.`, `${data.owner} led the deal.`];
  if (data.contacts.length > 0) {
    sentences.push(`Contacts at the customer: ${data.contacts.map((c) => `${c.name} (${text.contactRole[c.role]})`).join(", ")}.`);
  }
  if (data.expectedCloseDate) sentences.push(`Expected close date: ${formatDate(data.expectedCloseDate)}.`);
  sentences.push("Scheduling and kickoff are next.");
  return { subject: `We won ${data.opportunity} at ${data.company}`, body: sentences.join(" "), recipients: [] };
}
