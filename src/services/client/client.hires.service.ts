import { BookingRepository } from "../../repositories/booking/booking.repository";
import { ReviewRepository } from "../../repositories/booking/review.repository";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { prisma } from "../../helper/prisma";
import { ForbiddenError, NotFoundError } from "../../helper/errors";
import { paginate, parsePagination } from "../../utils/pagination";
import { SalaryPaymentRepository } from "../../repositories/booking/salaryPayment.repository";
import { isOverdue } from "../../utils/salarySchedule";
import type { ClientHiresQuery } from "../../utils/types/hireValidatorSchema";
import { AttendanceService } from "../booking/attendance.service";

export class ClientHiresService {
  private bookingRepo = new BookingRepository();
  private reviewRepo = new ReviewRepository();
  private driverProfileRepo = new DriverProfileRepository();
  private attendanceService = new AttendanceService();
  private salaryRepo = new SalaryPaymentRepository();

  // current_salary reads the rows the salary sweep keeps in step; syncing every row of a list here would cost a write per hire.
  async list(clientId: string, query: Record<string, unknown>, filters: ClientHiresQuery) {
    const pagination = parsePagination(query);
    const now = new Date();

    const { bookings, total } = await this.bookingRepo.findActiveHires(clientId, { ...pagination, includeOwed: true, q: filters.q });

    const [withToday, salaries] = await Promise.all([this.attendanceService.todayFor(bookings), this.salaryRepo.findCurrentForBookings(bookings.map(booking => booking.id), now)]);
    const byBooking = new Map(salaries.map(row => [row.bookingId, row]));

    const hires = withToday.map(hire => {
      const salary = byBooking.get(hire.id);

      return {
        ...hire,
        current_salary: salary
          ? { id: salary.id, status: salary.status, amount_minor: salary.amount_minor, currency: salary.currency, due_at: salary.due_at, period_start: salary.period_start, period_end: salary.period_end, overdue: isOverdue(salary, now) }
          : null,
      };
    });

    return paginate(hires, total, pagination);
  }

  async attendance(clientId: string, reference: string, month?: string) {
    return this.attendanceService.clientLog(clientId, reference, month);
  }

  async flagAttendance(clientId: string, reference: string, attendanceId: string, reason: string) {
    return this.attendanceService.flag(clientId, reference, attendanceId, reason);
  }

  // The hire detail carries the client's own review (if any) so the form knows
  // whether to render stars or the review already left, plus the driver's
  // public profile facts for the Haya Drivers profile card.
  async get(clientId: string, reference: string) {
    const booking = await this.bookingRepo.findByReference(reference);

    if (!booking) throw new NotFoundError("Hire not found");
    if (booking.clientId !== clientId) throw new ForbiddenError("That hire belongs to another client");

    const [review, driver, summary] = await Promise.all([
      this.reviewRepo.findByBooking(booking.id),
      booking.driverId
        ? prisma.user.findUnique({
            where: { id: booking.driverId },
            select: {
              gender: true,
              city: true,
              state_of_residence: true,
              driver_profile: {
                select: { driver_type: true, years_of_experience: true, expected_monthly_rate: true, rate_currency: true, trust_score: true },
              },
            },
          })
        : null,
      booking.driverId ? this.reviewRepo.summaryForSubject(booking.driverId) : null,
    ]);

    const [withToday] = await this.attendanceService.todayFor([booking]);

    return {
      ...withToday,
      my_review: review,
      driver_details: driver,
      driver_rating: summary?.average ?? 0,
      driver_review_count: summary?.total ?? 0,
    };
  }
}
