import { listMembers } from "@/lib/auth";
import { requireAdmin } from "@/lib/member";
import { AddMember, FillMembers, Member } from "./form";

/** Who may enter. For admins only; everyone else gets "not found". */
export default async function MembersPage() {
  const me = await requireAdmin();
  const members = await listMembers();
  const stopped = members.filter(({ active }) => !active).length;
  return (
    <div className="members">
      <h1>Достъп</h1>
      <AddMember />
      <FillMembers />
      <h2>
        В списъка <span className="number">{members.length}</span>
        {stopped > 0 && <small> (без достъп: {stopped})</small>}
      </h2>
      <ul>
        {members.map((member) => (
          <li key={member.id} data-stopped={!member.active || undefined}>
            <Member
              person={member}
              me={member.emails.includes(me.email.toLowerCase())}
              others={members
                .filter((other) => other !== member && other.admin === member.admin && other.active === member.active)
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
