import { BadRequestError, ForbiddenError, NotFoundError } from "../../helper/errors";
import { DriverSearchAlertRepository } from "../../repositories/booking/driverSearchAlert.repository";
import type { DriverSearchAlertInput } from "../../utils/types/bookingValidatorSchema";

export const MAX_ALERTS_PER_CLIENT = 20;

export class ClientSearchAlertsService {
  private alertRepo = new DriverSearchAlertRepository();

  async create(clientId: string, data: DriverSearchAlertInput) {
    const filters = { driver_type: data.driver_type ?? null, state: data.state ?? null, city: data.city ?? null, budget_max: data.budget_max ?? null };

    const existing = await this.alertRepo.findIdentical(clientId, filters);
    if (existing) return existing;

    if ((await this.alertRepo.countForClient(clientId)) >= MAX_ALERTS_PER_CLIENT) {
      throw new BadRequestError(`You can keep up to ${MAX_ALERTS_PER_CLIENT} search alerts - remove one to add another`);
    }

    return this.alertRepo.create({ ...filters, clientId });
  }

  async list(clientId: string) {
    return this.alertRepo.findForClient(clientId);
  }

  async remove(clientId: string, id: string) {
    const alert = await this.alertRepo.findById(id);

    if (!alert) throw new NotFoundError("Alert not found");
    if (alert.clientId !== clientId) throw new ForbiddenError("That alert belongs to another client");

    await this.alertRepo.delete(id);
  }
}
