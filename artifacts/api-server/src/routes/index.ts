import { Router, type IRouter } from "express";
import healthRouter from "./health";
import obfuscateRouter from "./obfuscate";
import runRouter from "./run";

const router: IRouter = Router();

router.use(healthRouter);
router.use(obfuscateRouter);
router.use(runRouter);

export default router;
