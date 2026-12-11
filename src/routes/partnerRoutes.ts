import { Router } from "express";
import { CvplaceController } from "../controllers/partner/cvplace.controller";
import { validateCvplaceKey } from "../middleware/validatePartnerKey";
import { credentialLimiter } from "../middleware/rateLimit";

export const partnerRouter = Router();

const cvplace = new CvplaceController();

partnerRouter.post("/cvplace/handoff", credentialLimiter, validateCvplaceKey, cvplace.handoff);
