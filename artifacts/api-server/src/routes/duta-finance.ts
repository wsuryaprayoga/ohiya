import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { DutaFinanceActionBody, GetDutaFinanceResponse } from "@workspace/api-zod";
import { transactFinance } from "../lib/duta-finance";
import { DomainError } from "../lib/domain-error";

const router: IRouter = Router();
router.use("/duta/finance", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!getAuth(req).userId) { res.status(401).json({ error: "Silakan masuk untuk melihat komisi." }); return; }
  next();
});
router.get("/duta/finance", async (req, res): Promise<void> => {
  res.json(GetDutaFinanceResponse.parse(await transactFinance(getAuth(req).userId!)));
});
router.post("/duta/finance/actions", async (req, res): Promise<void> => {
  const parsed = DutaFinanceActionBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Permintaan penarikan simulasi tidak valid." }); return; }
  res.json(GetDutaFinanceResponse.parse(await transactFinance(getAuth(req).userId!, parsed.data)));
});
const onError: ErrorRequestHandler = (error, req, res, next) => {
  if (!req.path.startsWith("/duta/finance")) { next(error); return; }
  if (error instanceof DomainError) { res.status(error.status).json({ error: error.message }); return; }
  req.log.error("Simulated finance request failed");
  res.status(503).json({ error: "Rincian komisi simulasi belum tersedia. Coba lagi." });
};
router.use(onError);
export default router;
