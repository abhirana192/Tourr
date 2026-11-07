import { createServer, initializeServer } from "./index";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function startServer(port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? "0.0.0.0") {
  await initializeServer();
  const { httpServer } = createServer();
  const spaPath = path.join(__dirname, "../spa");
  if (!fs.existsSync(spaPath)) throw new Error(`SPA directory not found: ${spaPath}`);

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      httpServer.off("error", reject);
      resolve();
    });
  });

  const address = httpServer.address();
  if (!address || typeof address === "string") throw new Error("Could not determine the local server port");
  console.log(`[Startup] Local server listening at http://${host}:${address.port}`);
  return { httpServer, port: address.port };
}

async function start() {
  try {
    await startServer();
  } catch (error) {
    console.error("[Startup] Failed to start server:", error);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on("SIGTERM", () => process.exit(0));
  process.on("SIGINT", () => process.exit(0));
  start();
}
