import { listMembers } from "@/lib/auth";
import { requireAdmin } from "@/lib/member";
import { AddMember, FillMembers, Member } from "./form";

/** Who may enter. For admins only; everyone else gets "not found". */
export default async function MembersPage() {
  const me = await requireAdmin();
  const members = await listMembers();
  return (
    <div className="members">
      <h1>Достъп</h1>
      <AddMember />
      <FillMembers />
      <h2>
        В списъка <span className="number">{members.length}</span>
      </h2>
      <ul>
        {members.map((member) => (
          <li key={member.id}>
            <Member
              person={member}
              me={member.emails.includes(me.email.toLowerCase())}
              others={members
                .filter((other) => other !== member && other.admin === member.admin)
                .map(({ emails, name }) => ({
                  email: emails[0],
                  label: name ? `${name} (${emails.join(", ")})` : emails.join(", "),
                }))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
