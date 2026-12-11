import type { Request, Response } from "express";
import { handleErrors } from "../../helper/handleErrors";
import { CvplaceHandoffService } from "../../services/partner/cvplaceHandoff.service";
import { cvplaceHandoffSchema } from "../../utils/types/partnerValidatorSchema";

export class CvplaceController {
  private handoffService = new CvplaceHandoffService();

  handoff = async (req: Request, res: Response) => {
    try {
      const result = await this.handoffService.handoff(cvplaceHandoffSchema.parse(req.body));

      res.status(result.status === "created" ? 201 : 200).json({ message: result.status === "created" ? "Driver account created" : "A driver account already exists for this email", data: result });
    } catch (error) {
      handleErrors({ res, error });
    }
  };
}
