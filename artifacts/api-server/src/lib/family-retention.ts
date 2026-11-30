import { logger } from "./logger";
import { purgeExpiredFamilyData } from "./family-service";

export function scheduleFamilyRetentionCleanup() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await purgeExpiredFamilyData(); }
    catch { logger.error("Family retention cleanup failed"); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(() => void run(), 60 * 60 * 1000);
  timer.unref();
}
