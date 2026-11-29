import { Router, type IRouter } from "express";
import healthRouter from "./health";
import weatherRouter from "./weather";
import dutaRouter from "./duta";
import analyticsRouter from "./analytics";
import adminAnalyticsRouter from "./admin-analytics";

const router: IRouter = Router();

router.use(healthRouter);
router.use(weatherRouter);
router.use(dutaRouter);
router.use(analyticsRouter);
router.use(adminAnalyticsRouter);

export default router;
