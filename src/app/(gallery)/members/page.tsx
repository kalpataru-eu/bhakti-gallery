import { listMembers } from "@/lib/auth";
import { requireAdmin } from "@/lib/member";
import { AddMember, ChangeMember } from "./form";

/** Who may enter. For admins only; everyone else gets "not found". */
export default async function MembersPage() {
  const me = await requireAdmin();
  const members = await listMembers();
  return (
    <div className="members">
      <h1>Достъп</h1>
      <AddMember />
      <h2>
        В списъка <span className="number">{members.length}</span>
      </h2>
      <ul>
        {members.map(({ email, admin }) => {
          const line = (
            <>
              {email} {admin && <strong>админ</strong>}
            </>
          );
          return (
            <li key={email}>
              {email === me.email.toLowerCase() ? (
                <p>{line}</p>
              ) : (
                <details name="member">
                  <summary>{line}</summary>
                  <ChangeMember email={email} admin={admin} />
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
