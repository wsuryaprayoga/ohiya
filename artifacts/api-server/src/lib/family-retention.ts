import { logger } from "./logger";
import { purgeExpiredFamilyData } from "./family-service";
import { checkFamilyPushReceipts } from "./family-push";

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
  let checking = false;
  const checkReceipts = async () => {
    if (checking) return;
    checking = true;
    try { await checkFamilyPushReceipts(); }
    catch { logger.error("Family push receipt check failed"); }
    finally { checking = false; }
  };
  void checkReceipts();
  const receiptTimer = setInterval(() => void checkReceipts(), 15 * 60 * 1000);
  receiptTimer.unref();
}
