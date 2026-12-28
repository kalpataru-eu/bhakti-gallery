import type { MetadataRoute } from "next";

/** Lets a phone install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Бхакти архив",
    short_name: "Бхакти архив",
    lang: "bg",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [192, 512].flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
