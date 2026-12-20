// Runs Sunn on a laptop with no AWS account: memory storage and a plain timer.
import { createServer } from "node:http";
import { createApp } from "../server/core.js";
import { memoryStorage } from "../server/memory-storage.js";
import { staticFile } from "../server/static.js";

const port = Number(process.env.PORT ?? 5180);
const waitMs = Number(process.env.BREAK_SECONDS ?? 600) * 1000;
const managerKey = process.env.MANAGER_KEY ?? "local-demo";

const app = createApp({
  storage: memoryStorage(), managerKey,
  startTimer: async (input) => void setTimeout(() => app.followUp(input).catch(console.error), waitMs),
});

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const path = decodeURIComponent(url.pathname);
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 500_000) return res.writeHead(413).end();
    }
    const api = await app.handle({ method: req.method, path, query: Object.fromEntries(url.searchParams), headers: req.headers, body });
    const reply = api ? { status: api.status, type: "application/json", body: JSON.stringify(api.body) } : await staticFile(path);
    res.writeHead(reply.status, { "content-type": reply.type, "cache-control": "no-store" }).end(reply.body);
  } catch (error) {
    if (error instanceof URIError || error.code === "ERR_INVALID_URL") return res.writeHead(400).end("Bad address");
    console.error(error);
    res.writeHead(500).end("Error");
  }
}).listen(port, "127.0.0.1", () => console.log(`Sunn: http://localhost:${port} (manager code: ${managerKey})`));
