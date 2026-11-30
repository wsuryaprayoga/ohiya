import { Router, type IRouter } from "express";
import healthRouter from "./health";
import weatherRouter from "./weather";
import dutaRouter from "./duta";
import dutaFinanceRouter from "./duta-finance";
import familyRouter from "./family";
import analyticsRouter from "./analytics";
import adminAnalyticsRouter from "./admin-analytics";

const router: IRouter = Router();

router.use(healthRouter);
router.use(weatherRouter);
router.use(dutaFinanceRouter);
router.use(dutaRouter);
router.use(familyRouter);
router.use(analyticsRouter);
router.use(adminAnalyticsRouter);

export default router;
