import Link from "next/link";
import { Thumb } from "@/components/Cards";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/catalog";
import { query } from "@/lib/db";
import { fileTitle } from "@/lib/drive/types";
import { requireAdmin } from "@/lib/member";
import { createStatistics, KINDS, spent, when } from "@/lib/statistics";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const MOST = 20;
const PERIODS = [
  ["30", "Последните 30 дни"],
  ["", "От началото"],
] as const;

type Props = { searchParams: Promise<{ days?: string | string[] }> };

/** Who comes and what is opened most. For admins only; everyone else gets "not found". */
export default async function StatisticsPage({ searchParams }: Props) {
  await requireAdmin();
  const days = (await searchParams).days === "30" ? 30 : null;
  const statistics = createStatistics(query);
  const [people, watched, catalog] = await Promise.all([
    statistics.visitors(),
    statistics.mostWatched(days),
    getCatalog(),
  ]);
  const files = new Map(catalog?.files.map((file) => [file.id, file]));
  const folders = new Map(catalog?.folders.map((folder) => [folder.id, folder.name.trim()]));
  const known = watched.flatMap(({ file, times }) => {
    const of = files.get(file);
    return of ? [{ of, times }] : [];
  });
  const came = people.filter(({ last }) => last);
  const absent = people.filter(({ last }) => !last);

  return (
    <div className="statistics">
      <h1>Статистика</h1>
      <p>Вижда се само от администраторите. Брои се от 29 декември 2026 г. нататък; по-старите посещения не са записани.</p>
      <section>
        <h2>
          Кой е влизал <span className="number">{came.length}</span>
        </h2>
        {came.length > 0 && (
          <div className="wide">
            <table>
              <thead>
                <tr>
                  <th scope="col">Име</th>
                  <th scope="col">Последно</th>
                  <th scope="col">Посещения</th>
                  <th scope="col">Последния път</th>
                  <th scope="col">Общо</th>
                </tr>
              </thead>
              <tbody>
                {came.map(({ person, name, emails, last, visits, stayed, seconds }) => (
                  <tr key={person}>
                    <th scope="row">{name ?? emails[0]}</th>
                    <td>{when(new Date(last!))}</td>
                    <td>{visits}</td>
                    <td>{spent(stayed)}</td>
                    <td>{spent(seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {absent.length > 0 && (
          <details>
            <summary>Без посещение, откакто се брои: {absent.length}</summary>
            <p>{absent.map(({ name, emails }) => name ?? emails[0]).join(", ")}</p>
          </details>
        )}
      </section>
      <section>
        <h2>Най-гледани</h2>
        <ul className="filter" aria-label="Период">
          {PERIODS.map(([value, label]) => (
            <li key={value}>
              <Link href={value ? `/statistics?days=${value}` : "/statistics"} aria-current={(days === 30) === (value === "30") ? "page" : undefined}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="tops">
          {KINDS.map(([kind, title]) => {
            const most = known.filter(({ of }) => of.kind === kind).slice(0, MOST);
            return (
              <section key={kind}>
                <h3>{title}</h3>
                {!most.length && <p>Още няма.</p>}
                <ol>
                  {most.map(({ of, times }) => (
                    <li key={of.id}>
                      <Link
                        href={kind === "photo" ? `/f/${of.folder}?type=photo` : kind === "video" ? `/v/${of.id}` : `/a/${of.id}?f=${of.folder}`}
                        prefetch={false}
                      >
                        <span className="cover">{kind === "audio" ? <Icon name="audio" /> : <Thumb id={of.id} />}</span>
                        <span className="name">
                          {fileTitle(of.name)}
                          <small>{folders.get(of.folder)}</small>
                        </span>
                        <span className="number">{times}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}
