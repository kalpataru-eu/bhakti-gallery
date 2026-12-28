import type { MetadataRoute } from "next";

/** Lets a phone install the site as an app; a developer's copy looks different beside it. */
export default function manifest(): MetadataRoute.Manifest {
  const local = process.env.NODE_ENV === "development";
  const name = local ? "Бхакти ТЕСТ" : "Бхакти архив";
  return {
    name,
    short_name: name,
    lang: "bg",
    start_url: "/",
    display: "standalone",
    background_color: "#121212",
    theme_color: "#121212",
    icons: [192, 512].flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/${local ? "test" : "icon"}-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
