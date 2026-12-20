import { transaction } from "../server/db.js";
import { schedule } from "../server/scheduler.js";
import type { IncomingMessage, ServerResponse } from "node:http";
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  ) {
    res.writeHead(401).end();
    return;
  }
  await transaction(null, async (q) => {
    await q("delete from checks where checked_at < now()-interval '30 days'");
    await q("delete from throttle where expires<now()");
  });
  await schedule();
  res.end("OK");
}
