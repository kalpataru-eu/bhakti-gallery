import Link from "next/link";
import "./gallery.css";

// No member check here: a layout is not re-rendered between pages.
export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="top">
        <Link href="/">Бхакти архив</Link>
      </header>
      <main className="gallery">{children}</main>
    </>
  );
}
