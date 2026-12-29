import { Settings } from "@/components/Settings";
import { requireMember } from "@/lib/member";

export default async function SettingsPage() {
  await requireMember();
  return (
    <>
      <h1>Настройки</h1>
      <p className="settings-note">Така се отваря сайтът на това устройство. С иконките по страниците винаги можеш да смениш изгледа и размера за момента.</p>
      <Settings />
    </>
  );
}
