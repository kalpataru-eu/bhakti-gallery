import { Suspense } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Brand } from "@/components/Brand";
import { InstallApp } from "@/components/InstallApp";
import { LinkWait } from "@/components/LinkWait";
import { PickingBar } from "@/components/Picking";
import { Pulse } from "@/components/Pulse";
import { TopNav } from "@/components/TopNav";
import { currentProfile } from "@/lib/member";
import "./gallery.css";

// No member check here: a layout is not re-rendered between pages.
export default async function GalleryLayout({ children }: { children: React.ReactNode }) {
  const profile = await currentProfile();
  return (
    <>
      <header className="top">
        <Brand />
        {/* Reads the address only; the pages below stay outside this boundary. */}
        <Suspense>
          <TopNav />
          <LinkWait />
        </Suspense>
        {profile && <AccountMenu profile={profile} version={process.env.APP_VERSION ?? ""} />}
      </header>
      {profile && <InstallApp closable />}
      <main className="gallery">{children}</main>
      {profile && <PickingBar />}
      {profile && <Pulse />}
    </>
  );
}
