import type { StaffingRequest } from "../../generated/prisma/client";
import { ForbiddenError, NotFoundError } from "../../helper/errors";
import { HireRequestRepository } from "../../repositories/booking/hireRequest.repository";
import { StaffingRequestRepository } from "../../repositories/booking/staffingRequest.repository";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { toMinorUnits } from "../../utils/money";
import { paginate, parsePagination } from "../../utils/pagination";
import { rateMarket } from "../../utils/rateMarket";
import { generateReference } from "../../utils/reference";
import type { CreateStaffingRequestInput, RequestMatchesQuery, StaffingRequestListQuery } from "../../utils/types/requestValidatorSchema";
import type { DriverSearchInput } from "../../utils/types/bookingValidatorSchema";
import { ClientDriverSearchService } from "./client.driverSearch.service";

const TOP_MATCHES = 4;

type LinkedHire = Awaited<ReturnType<HireRequestRepository["findLinkedToStaffingRequests"]>>[number];

export const requestMatchFilters = (request: Pick<StaffingRequest, "driver_type" | "state" | "budget">) => ({ driver_type: request.driver_type, state: request.state, budget_max: request.budget });

const fullName = (person: { first_name: string | null; last_name: string | null } | null | undefined) => (person ? [person.first_name, person.last_name].filter(Boolean).join(" ") || null : null);

const presentHire = (linked: LinkedHire[]) => {
  const hire = linked.find(row => row.status === "PAID") ?? linked[0];

  if (!hire) return null;

  return { reference: hire.reference, status: hire.status, driver_name: fullName(hire.assignments[0]?.driver ?? hire.driver) };
};

export class ClientRequestsService {
  private requestRepo = new StaffingRequestRepository();
  private hireRepo = new HireRequestRepository();
  private driverProfileRepo = new DriverProfileRepository();
  private driverSearch = new ClientDriverSearchService();

  async create(clientId: string, data: CreateStaffingRequestInput) {
    const { budget, ...rest } = data;

    return this.requestRepo.create({
      ...rest,
      clientId,
      reference: generateReference("REQ"),
      budget: toMinorUnits(budget),
    });
  }

  async list(clientId: string, query: Record<string, unknown>, filters: StaffingRequestListQuery) {
    const pagination = parsePagination(query);

    const { requests, total } = await this.requestRepo.findForClient(clientId, { ...pagination, status: filters.status });
    const ids = requests.map(request => request.id);

    const [counts, linked, matched] = await Promise.all([
      this.requestRepo.applicationCounts(ids),
      this.hireRepo.findLinkedToStaffingRequests(ids),
      Promise.all(requests.map(request => (request.status === "OPEN" ? this.topMatches(request) : null))),
    ]);

    const enriched = requests.map((request, index) => ({
      ...request,
      applicants: counts.get(request.id)?.applicants ?? 0,
      shortlisted: counts.get(request.id)?.shortlisted ?? 0,
      matched: matched[index],
      hire: presentHire(linked.filter(row => row.staffingRequestId === request.id)),
    }));

    return paginate(enriched, total, pagination);
  }

  async close(clientId: string, reference: string) {
    const request = await this.ownedRequest(clientId, reference);

    if (request.status === "CLOSED") return request;

    return this.requestRepo.update(request.id, { status: "CLOSED", closed_at: new Date() });
  }

  // Applicants come first; beneath them, verified drivers matching the request. The market covers the type and state without the budget, so it shows what the budget is cutting out.
  async matches(clientId: string, reference: string, query: Record<string, unknown>, options: RequestMatchesQuery) {
    const request = await this.ownedRequest(clientId, reference);

    const [applicants, matched, pool] = await Promise.all([
      this.requestRepo.applicantsForRequest(request.id),
      this.driverSearch.search(query, { ...requestMatchFilters(request), sort: options.sort } as DriverSearchInput),
      this.driverProfileRepo.findFacetPool({ driver_type: request.driver_type, state: request.state }),
    ]);

    const within = pool.filter(driver => driver.expected_monthly_rate === null || driver.expected_monthly_rate <= request.budget).length;

    return {
      request,
      applicants,
      matched,
      market: rateMarket(pool.map(driver => driver.expected_monthly_rate)),
      within_budget_pct: pool.length ? Math.round((within / pool.length) * 100) : null,
      pool_size: pool.length,
    };
  }

  private async topMatches(request: StaffingRequest) {
    const { drivers, total } = await this.driverProfileRepo.search({ page: 1, limit: TOP_MATCHES, ...requestMatchFilters(request) });

    return {
      total,
      top: drivers.map(driver => ({ id: driver.userId, first_name: driver.user.first_name, last_name: driver.user.last_name, profile_pic: driver.user.profile_pic, trust_score: driver.trust_score })),
    };
  }

  private async ownedRequest(clientId: string, reference: string) {
    const request = await this.requestRepo.findByReference(reference);

    if (!request) throw new NotFoundError("Request not found");
    if (request.clientId !== clientId) throw new ForbiddenError("That request belongs to another client");

    return request;
  }
}
