import Link from "next/link";
import { Card } from "@/components/Card";

export default function NotFound() {
  return (
    <Card>
      <h1>Няма такава страница</h1>
      <Link href="/">Към началото</Link>
    </Card>
  );
}
