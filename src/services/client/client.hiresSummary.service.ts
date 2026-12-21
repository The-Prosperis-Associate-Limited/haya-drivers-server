import { BookingRepository } from "../../repositories/booking/booking.repository";
import { HireRequestRepository } from "../../repositories/booking/hireRequest.repository";
import { SalaryPaymentRepository } from "../../repositories/booking/salaryPayment.repository";
import { SALARY_GRACE_DAYS } from "../../utils/salarySchedule";
import { AttendanceService } from "../booking/attendance.service";

const DAY_MS = 24 * 60 * 60 * 1000;

export class ClientHiresSummaryService {
  private bookingRepo = new BookingRepository();
  private hireRepo = new HireRequestRepository();
  private salaryRepo = new SalaryPaymentRepository();
  private attendanceService = new AttendanceService();

  async summary(clientId: string) {
    const now = new Date();
    const endOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 1);
    const overdueBefore = new Date(now.getTime() - SALARY_GRACE_DAYS * DAY_MS);

    const [activeDrivers, startingSoon, onDuty, inProgress, salaries, openHireRequests, awaitingPayment] = await Promise.all([
      this.bookingRepo.countActiveDriversForClient(clientId),
      this.bookingRepo.findStartingSoonForClient(clientId, now),
      this.attendanceService.countOnDutyForClient(clientId),
      this.bookingRepo.countForClientByStatus(clientId, "IN_PROGRESS"),
      this.salaryRepo.dueSummaryForClient(clientId, endOfMonth, overdueBefore),
      this.hireRepo.countOpenForClient(clientId),
      this.hireRepo.countForClientByStatus(clientId, ["INVOICED"]),
    ]);

    return {
      active_drivers: activeDrivers,
      starting_soon: startingSoon.count,
      next_start_at: startingSoon.next_start_at?.toISOString() ?? null,
      on_duty_today: onDuty,
      in_progress: inProgress,
      salaries_due: { ...salaries, next_due_at: salaries.next_due_at?.toISOString() ?? null },
      open_hire_requests: openHireRequests,
      awaiting_payment: awaitingPayment,
      currency: "NGN",
    };
  }
}
