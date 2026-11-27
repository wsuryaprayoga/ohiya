import { Router, type IRouter } from "express";
import healthRouter from "./health";
import weatherRouter from "./weather";
import dutaRouter from "./duta";

const router: IRouter = Router();

router.use(healthRouter);
router.use(weatherRouter);
router.use(dutaRouter);

export default router;
