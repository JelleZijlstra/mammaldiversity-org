// @ts-check
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import pagefind from "astro-pagefind";
import partytown from "@astrojs/partytown";
import preact from "@astrojs/preact";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://www.mammaldiversity.org/",
  integrations: [
    tailwind(),
    preact(),
    pagefind(),
    sitemap({
      // Keep error pages out of the sitemap.
      filter: (page) => !/\/404\/?$/.test(new URL(page).pathname),
    }),
    partytown({
      config: {
        forward: ["dataLayer.push"],
      },
    }),
  ],
});
