import { getCompanyChoices } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { NewCompanyDialog } from "./new-company-dialog";
import { NewContactDialog } from "./new-contact-dialog";
import { NewOpportunityDialog } from "./new-opportunity-dialog";

// Server components that gather what each Add form needs: the users, who is acting,
// and the companies a record can belong to.

type Variant = "button" | "link";

export async function AddCompany({ variant = "button" }: { variant?: Variant }) {
  const users = await getUsers();
  const current = await getCurrentUser(users);
  return <NewCompanyDialog users={users} currentUserId={current.id} variant={variant} />;
}

export async function AddContact({
  variant = "button",
  fixedCompany,
}: {
  variant?: Variant;
  fixedCompany?: { id: number; name: string };
}) {
  const users = await getUsers();
  const [current, companies] = await Promise.all([getCurrentUser(users), fixedCompany ? [] : getCompanyChoices()]);
  return (
    <NewContactDialog users={users} currentUserId={current.id} companies={companies} fixedCompany={fixedCompany} variant={variant} />
  );
}

export async function AddOpportunity({
  variant = "button",
  fixedCompany,
}: {
  variant?: Variant;
  fixedCompany?: { id: number; name: string };
}) {
  const users = await getUsers();
  const [current, companies] = await Promise.all([getCurrentUser(users), fixedCompany ? [] : getCompanyChoices()]);
  return (
    <NewOpportunityDialog users={users} currentUserId={current.id} companies={companies} fixedCompany={fixedCompany} variant={variant} />
  );
}
