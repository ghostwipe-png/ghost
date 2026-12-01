import fs from "node:fs";
import path from "node:path";

const cssPath = path.resolve("public/styles.css");
if (fs.existsSync(cssPath)) {
  const bytes = fs.statSync(cssPath).size;
  console.log(`public/styles.css size: ${bytes} bytes`);
} else {
  console.log("public/styles.css not built yet; run pnpm run css:build");
}
