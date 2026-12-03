import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://kapish505.tech",
  trailingSlash: "ignore",
  build: { format: "directory" },
});
