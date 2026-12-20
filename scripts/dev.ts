import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { local } from "./local.js";
import { handler } from "../server/http.js";
import { runChecks } from "../server/worker.js";
await mkdir("var", { recursive: true });
const { db, auth } = await local(
  process.env.PULSE_TEST ? undefined : "var/database",
);
const tick = () => runChecks(db).catch(console.error);
setInterval(tick, 5000);
createServer(
  handler(db, auth, async () => {
    void tick();
  }),
).listen(4310, "127.0.0.1");
const child = spawn(
  process.execPath,
  ["node_modules/@angular/cli/bin/ng.js", "serve", "--host", "127.0.0.1"],
  { stdio: "inherit" },
);
child.on("exit", (code) => process.exit(code ?? 0));
