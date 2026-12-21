import { Response } from "express";
import { handleErrors } from "../../helper/handleErrors";
import { IUserRequest } from "../../interface";
import { ClientSearchAlertsService } from "../../services/client/client.searchAlerts.service";
import { driverSearchAlertSchema } from "../../utils/types/bookingValidatorSchema";

export class ClientSearchAlertsController {
  private alertsService = new ClientSearchAlertsService();

  create = async (req: IUserRequest, res: Response) => {
    try {
      const data = driverSearchAlertSchema.parse(req.body);

      const result = await this.alertsService.create(req.userId as string, data);

      res.status(201).json({ message: "We'll tell you when a new driver matches this search", data: result });
    } catch (error) {
      handleErrors({ res, error });
    }
  };

  list = async (req: IUserRequest, res: Response) => {
    try {
      const result = await this.alertsService.list(req.userId as string);

      res.status(200).json({ message: "Search alerts fetched successfully", data: result });
    } catch (error) {
      handleErrors({ res, error });
    }
  };

  remove = async (req: IUserRequest, res: Response) => {
    try {
      await this.alertsService.remove(req.userId as string, req.params.id);

      res.status(200).json({ message: "Search alert removed" });
    } catch (error) {
      handleErrors({ res, error });
    }
  };
}
