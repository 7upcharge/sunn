// Serves the web folder, both on AWS Lambda and on a laptop.
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../web", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
};
const PAGES = { "/": "index.html", "/customer": "customer.html", "/manager": "manager.html", "/demo": "demo.html" };

/** path must already be URL-decoded. */
export async function staticFile(path) {
  const file = normalize(join(root, PAGES[path] ?? path));
  const type = TYPES[extname(file)];
  if (!file.startsWith(root + sep) || !type) return { status: 404, type: "text/plain", body: "Not found" };
  try {
    return { status: 200, type, body: await readFile(file, "utf8") };
  } catch (error) {
    if (["ENOENT", "EISDIR", "ENOTDIR"].includes(error.code)) return { status: 404, type: "text/plain", body: "Not found" };
    throw error;
  }
}
