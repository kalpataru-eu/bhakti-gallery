import { Suspense } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Brand } from "@/components/Brand";
import { InstallApp } from "@/components/InstallApp";
import { LinkWait } from "@/components/LinkWait";
import { PickingBar } from "@/components/Picking";
import { PlayerSheet } from "@/components/PlayerSheet";
import { Pulse } from "@/components/Pulse";
import { Listening } from "@/components/Listening";
import { MiniPlayer } from "@/components/MiniPlayer";
import { TopNav } from "@/components/TopNav";
import { currentProfile } from "@/lib/member";
import "./gallery.css";

// No member check here: a layout is not re-rendered between pages.
export default async function GalleryLayout({ children }: { children: React.ReactNode }) {
  const profile = await currentProfile();
  return (
    <Listening>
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
      {profile && <MiniPlayer />}
      {profile && <PlayerSheet />}
      {profile && <PickingBar />}
      {profile && <Pulse />}
    </Listening>
  );
}
