import { StaffingRequestRepository } from "../../repositories/booking/staffingRequest.repository";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { rateMarket } from "../../utils/rateMarket";
import { requestMatchFilters } from "./client.requests.service";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export class ClientRequestsSummaryService {
  private requestRepo = new StaffingRequestRepository();
  private driverProfileRepo = new DriverProfileRepository();

  async summary(clientId: string) {
    const weekAgo = new Date(Date.now() - WEEK_MS);

    const [open, closed, closedWithHire, openRequests, latest] = await Promise.all([
      this.requestRepo.countForClient(clientId, "OPEN"),
      this.requestRepo.countForClient(clientId, "CLOSED"),
      this.requestRepo.countClosedWithPaidHire(clientId),
      this.requestRepo.findOpenCriteriaForClient(clientId),
      this.requestRepo.findLatestForClient(clientId),
    ]);

    const [matchedTotals, newIds, market] = await Promise.all([
      Promise.all(openRequests.map(request => this.driverProfileRepo.countMatching(requestMatchFilters(request)))),
      Promise.all(openRequests.map(request => this.driverProfileRepo.findMatchingIds({ ...requestMatchFilters(request), approved_since: weekAgo }))),
      this.market(latest?.state ?? null),
    ]);

    return {
      open,
      closed,
      closed_with_hire: closedWithHire,
      matched_total: matchedTotals.reduce((sum, count) => sum + count, 0),
      matched_new_this_week: new Set(newIds.flat()).size,
      market,
      currency: "NGN",
    };
  }

  private async market(state: string | null) {
    if (state) {
      const local = rateMarket((await this.driverProfileRepo.findFacetPool({ state })).map(driver => driver.expected_monthly_rate));
      if (local) return { ...local, state };
    }

    const national = rateMarket((await this.driverProfileRepo.findFacetPool({})).map(driver => driver.expected_monthly_rate));

    return national && { ...national, state: null };
  }
}
