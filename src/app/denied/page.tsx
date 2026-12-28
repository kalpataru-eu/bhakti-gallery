import Link from "next/link";
import { Card } from "@/components/Card";

export default function Denied() {
  return (
    <Card>
      <h1>Няма достъп</h1>
      <p>Този имейл няма достъп. Пишете на администратора на архива.</p>
      <Link href="/signin">Вход с друг имейл</Link>
    </Card>
  );
}
