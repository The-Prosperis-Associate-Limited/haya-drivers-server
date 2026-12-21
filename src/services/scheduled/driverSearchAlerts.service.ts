import type { $Enums } from "../../generated/prisma/client";
import { DriverSearchAlertRepository } from "../../repositories/booking/driverSearchAlert.repository";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { toMajorUnits } from "../../utils/money";
import { queueEmail } from "../../workers/globalEmailQueueHandler";
import { JOB_KEY } from "../../workers/jobKeys";
import { NotificationService } from "../shared/notification.service";

const alertRepo = new DriverSearchAlertRepository();
const driverProfileRepo = new DriverProfileRepository();
const notificationService = new NotificationService();

const { CLIENT_URL } = process.env;

const TYPE_LABELS: Record<$Enums.DriverType, string> = {
  CORPORATE_DRIVER: "Corporate driver",
  PRIVATE_DRIVER: "Private driver",
  LOGISTICS_DRIVER: "Logistics driver",
  RIDE_HAILING_DRIVER: "Ride-hailing driver",
  HEAVY_DUTY_DRIVER: "Heavy-duty driver",
};

type Alert = Awaited<ReturnType<DriverSearchAlertRepository["findForSweep"]>>[number];

const searchPath = (alert: Alert) => {
  const params = new URLSearchParams();

  if (alert.driver_type) params.set("driver_type", alert.driver_type);
  if (alert.state) params.set("state", alert.state);
  if (alert.city) params.set("city", alert.city);
  if (alert.budget_max !== null) params.set("budget", String(toMajorUnits(alert.budget_max)));

  const query = params.toString();

  return `/marketplace/search${query ? `?${query}` : ""}`;
};

const processAlert = async (alert: Alert) => {
  const drivers = await driverProfileRepo.findApprovedSince(
    { driver_type: alert.driver_type ?? undefined, state: alert.state ?? undefined, city: alert.city ?? undefined, budget_max: alert.budget_max ?? undefined },
    alert.last_checked_at,
  );

  if (!drivers.length) return false;

  const path = searchPath(alert);
  const count = drivers.length;

  await notificationService.notify({
    recipientId: alert.clientId,
    type: "INFO",
    title: count === 1 ? "A new driver matches your search" : `${count} new drivers match your search`,
    message: `${drivers
      .slice(0, 3)
      .map(driver => driver.user.first_name ?? "A driver")
      .join(", ")}${count > 3 ? ` and ${count - 3} more` : ""} just got verified and fit a search you saved.`,
    actionUrl: path,
    metadata: { alertId: alert.id },
  });

  // The alert is the opt-in, and deleting it is the off switch, so no preference gates this email.
  await queueEmail(JOB_KEY.DRIVER_SEARCH_ALERT, {
    email: alert.client.email,
    first_name: alert.client.first_name ?? "there",
    total: count,
    drivers: drivers.slice(0, 3).map(driver => ({
      name: driver.user.first_name ?? "Verified driver",
      detail: [driver.driver_type ? TYPE_LABELS[driver.driver_type] : "Driver", [driver.user.city, driver.user.state_of_residence].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
    })),
    searchUrl: `${CLIENT_URL}${path}`,
  }).catch(error => console.error("Driver search alert email failed", error));

  return true;
};

export const driverSearchAlerts = async () => {
  const startedAt = new Date();
  const alerts = await alertRepo.findForSweep();
  const checked: string[] = [];
  let notified = 0;

  for (const alert of alerts) {
    try {
      if (await processAlert(alert)) notified += 1;
      checked.push(alert.id);
    } catch (error) {
      console.error(`Driver search alert ${alert.id} failed`, error);
    }
  }

  await alertRepo.markChecked(checked, startedAt);

  return `${notified} of ${alerts.length} search alert(s) had new drivers`;
};
