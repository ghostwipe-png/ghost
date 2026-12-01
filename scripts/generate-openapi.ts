import fs from "node:fs";
import path from "node:path";

const specPath = path.resolve("docs/openapi.yaml");
if (!fs.existsSync(specPath)) {
  console.error("Missing docs/openapi.yaml");
  process.exit(1);
}
const content = fs.readFileSync(specPath, "utf8");
if (!content.includes("openapi: 3.1.0")) {
  console.error("docs/openapi.yaml must declare openapi: 3.1.0");
  process.exit(1);
}
console.log("Verified OpenAPI 3.1 spec at docs/openapi.yaml");
