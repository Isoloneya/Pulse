import { QueueClient } from "@vercel/queue";
import { tick } from "../server/scheduler.js";
export default new QueueClient().handleNodeCallback(tick);
