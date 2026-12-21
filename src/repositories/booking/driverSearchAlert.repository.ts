import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../helper/prisma";

export type AlertFilters = Pick<Prisma.DriverSearchAlertUncheckedCreateInput, "driver_type" | "state" | "city" | "budget_max">;

export class DriverSearchAlertRepository {
  async create(data: Prisma.DriverSearchAlertUncheckedCreateInput) {
    return prisma.driverSearchAlert.create({ data });
  }

  async findById(id: string) {
    return prisma.driverSearchAlert.findUnique({ where: { id } });
  }

  async findIdentical(clientId: string, filters: AlertFilters) {
    return prisma.driverSearchAlert.findFirst({
      where: { clientId, driver_type: filters.driver_type ?? null, state: filters.state ?? null, city: filters.city ?? null, budget_max: filters.budget_max ?? null },
    });
  }

  async findForClient(clientId: string) {
    return prisma.driverSearchAlert.findMany({ where: { clientId }, orderBy: { createdAt: "desc" } });
  }

  async countForClient(clientId: string) {
    return prisma.driverSearchAlert.count({ where: { clientId } });
  }

  async delete(id: string) {
    return prisma.driverSearchAlert.delete({ where: { id } });
  }

  async findForSweep() {
    return prisma.driverSearchAlert.findMany({
      where: { client: { account_status: "ACTIVE", anonymised_at: null } },
      include: { client: { select: { email: true, first_name: true } } },
    });
  }

  async markChecked(ids: string[], at: Date) {
    if (!ids.length) return;

    await prisma.driverSearchAlert.updateMany({ where: { id: { in: ids } }, data: { last_checked_at: at } });
  }
}
