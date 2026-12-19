import * as esbuild from "esbuild";
import { cpSync, existsSync, mkdirSync } from "node:fs";

const dev = process.argv.includes("--dev");

const copyStatic = () => {
  mkdirSync("dist", { recursive: true });
  cpSync("node_modules/@ruffle-rs/ruffle", "dist/ruffle", { recursive: true });
  if (existsSync("src/assets")) {
    cpSync("src/assets", "dist/assets", { recursive: true });
  }
};

const options = {
  entryPoints: ["src/main.ts", "src/style.css", "src/index.html"],
  outbase: "src",
  outdir: "dist",
  bundle: true,
  sourcemap: true,
  target: "es2022",
  loader: { ".html": "copy" },
  logLevel: "info",
};

copyStatic();

if (dev) {
  const ctx = await esbuild.context({
    ...options,
    banner: {
      js: `new EventSource("/esbuild").addEventListener("change", () => location.reload());`,
    },
  });
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: "dist", port: 3000 });
  console.log(`\n  Dev server: http://localhost:${port}\n`);
} else {
  await esbuild.build({ ...options, minify: true, sourcemap: false });
}