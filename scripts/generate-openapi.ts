import { GHOST_OPENAPI_SPEC } from "../src/config/openapi-spec";

declare const process: {
  cwd(): string;
};

interface FsLike {
  mkdirSync(dirPath: string, options?: { recursive?: boolean }): void;
  writeFileSync(filePath: string, data: string, encoding?: string): void;
}

const req = (globalThis as { require?: (id: string) => FsLike }).require;
if (typeof req !== "function") {
  throw new Error("Filesystem module unavailable in this runtime");
}

const fs = req("node:fs");
const cwd =
  typeof process !== "undefined" && typeof process.cwd === "function" ? process.cwd() : ".";
const docsDir = `${cwd.replace(/\\/g, "/").replace(/\/+$/, "")}/docs`;

fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(
  `${docsDir}/openapi.yaml`,
  `${JSON.stringify(GHOST_OPENAPI_SPEC, null, 2)}\n`,
  "utf8"
);

console.log("Generated docs/openapi.yaml from GHOST_OPENAPI_SPEC");
