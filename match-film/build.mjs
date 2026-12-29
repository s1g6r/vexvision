import { buildSync } from "esbuild"; import fs from "fs";
const r = buildSync({ entryPoints: ["src/app.js"], bundle: true, minify: true, format: "iife", write: false, loader: { ".json": "json" }, target: "es2022" });
const f = (n, w, p) => `@font-face{font-family:"${n}";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(p).toString("base64")}) format("woff2")}`;
const fonts = f("Schibsted", "400 900", "node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2") + f("Sofia XC", 800, "node_modules/@fontsource/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-800-normal.woff2");
let h = fs.readFileSync("src/index.html", "utf8"); h = h.replace("/*FONTS*/", () => fonts).replace("/*APP*/", () => r.outputFiles[0].text.replace(/<\/script/g, "<\\/script")); fs.writeFileSync("index.html", h); console.log((h.length / 1e6).toFixed(2), "MB");
