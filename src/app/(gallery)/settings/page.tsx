import { Settings } from "@/components/Settings";
import { isAdmin } from "@/lib/auth";
import { requireMember } from "@/lib/member";

export default async function SettingsPage() {
  const { email } = await requireMember();
  return (
    <>
      <h1>Настройки</h1>
      <p className="settings-note">Така се отваря сайтът на това устройство. С иконките по страниците винаги можеш да го смениш за момента.</p>
      <Settings admin={await isAdmin(email)} />
    </>
  );
}
