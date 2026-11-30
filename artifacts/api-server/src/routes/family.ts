import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { getAuth } from "@clerk/express";
import {
  FamilyActionBody, GetFamilyDashboardResponse, SearchFamilyUserQueryParams,
  SearchFamilyUserResponse, SetFamilyPushDeviceBody, SetFamilyPushDeviceResponse, SyncFamilyProgressBody,
} from "@workspace/api-zod";
import { getFamilyDashboard, performFamilyAction, searchFamilyUsername, syncFamilyProgress } from "../lib/family-service";
import { removeFamilyPushDevices, setFamilyPushDevice } from "../lib/family-push";
import { DomainError } from "../lib/domain-error";

const router: IRouter = Router();
// Bounded per-process admission control for exact-match directory lookups/actions.
// Persistent connection and reminder rules are enforced transactionally as well.
const windows = new Map<string, { until: number; count: number }>();
function allowed(key: string, maximum: number) {
  const now = Date.now();
  if (windows.size > 10000) for (const [k, v] of windows) if (v.until <= now) windows.delete(k);
  const item = windows.get(key);
  if (!item || item.until <= now) { windows.set(key, { until: now + 60000, count: 1 }); return true; }
  item.count++;
  return item.count <= maximum;
}
router.use("/family", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: "Silakan masuk untuk mengakses Keluarga." }); return; }
  if (!allowed(`${userId}:${req.path.startsWith("/search") ? "search" : req.method}`, req.path.startsWith("/search") ? 15 : 60)) {
    res.status(429).json({ error: "Terlalu banyak permintaan. Coba satu menit lagi." }); return;
  }
  next();
});
router.get("/family/dashboard", async (req, res): Promise<void> => {
  res.json(GetFamilyDashboardResponse.parse(await getFamilyDashboard(getAuth(req).userId!)));
});
router.get("/family/search", async (req, res): Promise<void> => {
  const parsed = SearchFamilyUserQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Username tidak valid." }); return; }
  res.json(SearchFamilyUserResponse.parse(await searchFamilyUsername(getAuth(req).userId!, parsed.data.username)));
});
router.post("/family/actions", async (req, res): Promise<void> => {
  const parsed = FamilyActionBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Aksi Keluarga tidak valid." }); return; }
  res.json(GetFamilyDashboardResponse.parse(await performFamilyAction(getAuth(req).userId!, parsed.data)));
});
router.put("/family/progress", async (req, res): Promise<void> => {
  const parsed = SyncFamilyProgressBody.extend({
    days: SyncFamilyProgressBody.shape.days.element.strict().array().max(14),
  }).strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Ringkasan hanya boleh berisi tanggal, total, target dan waktu minum terakhir yang disetujui." }); return; }
  await syncFamilyProgress(getAuth(req).userId!, parsed.data);
  res.sendStatus(204);
});
router.put("/family/push-device", async (req, res): Promise<void> => {
  const parsed = SetFamilyPushDeviceBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Pengaturan notifikasi perangkat tidak valid." }); return; }
  const result = await setFamilyPushDevice(getAuth(req).userId!, parsed.data.enabled, parsed.data.expoPushToken);
  res.json(SetFamilyPushDeviceResponse.parse(result));
});
router.delete("/family/push-device", async (req, res): Promise<void> => {
  await removeFamilyPushDevices(getAuth(req).userId!);
  res.sendStatus(204);
});
const onError: ErrorRequestHandler = (error, req, res, next) => {
  if (!req.path.startsWith("/family")) { next(error); return; }
  if (error instanceof DomainError) { res.status(error.status).json({ error: error.message }); return; }
  req.log.error("Family request failed");
  res.status(503).json({ error: "Layanan Keluarga belum tersedia. Coba lagi sebentar." });
};
router.use(onError);
export default router;
