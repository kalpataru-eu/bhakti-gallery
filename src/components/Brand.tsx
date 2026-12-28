import Link from "next/link";

/** The society's logo with the archive's name; its lettering is loaded in the root layout. */
export function Brand() {
  return (
    <Link href="/" className="brand">
      {/* eslint-disable-next-line @next/next/no-img-element -- small, and already the right size */}
      <img src="/bvo.png" alt="" width={56} height={56} />
      <span>
        <strong>Бхакти архив</strong>
        <small>Българско Ваишнава Общество</small>
      </span>
    </Link>
  );
}
