import type { $Enums } from "../../generated/prisma/client";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { rateMarket } from "../../utils/rateMarket";
import type { DriverFacetsInput } from "../../utils/types/bookingValidatorSchema";

const DRIVER_TYPES: $Enums.DriverType[] = ["CORPORATE_DRIVER", "PRIVATE_DRIVER", "LOGISTICS_DRIVER", "RIDE_HAILING_DRIVER", "HEAVY_DUTY_DRIVER"];
const TOP_AREAS = 8;
const BUDGET_STEP_MINOR = 1_000_000;

type PoolRow = Awaited<ReturnType<DriverProfileRepository["findFacetPool"]>>[number];

const byArea = (pool: PoolRow[]) => {
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();

  for (const driver of pool) {
    const city = driver.user.city?.trim();
    if (!city) continue;

    const group = groups.get(city.toLowerCase()) ?? { count: 0, spellings: new Map<string, number>() };
    group.count += 1;
    group.spellings.set(city, (group.spellings.get(city) ?? 0) + 1);
    groups.set(city.toLowerCase(), group);
  }

  return [...groups.values()]
    .map(group => ({ area: [...group.spellings].sort((a, b) => b[1] - a[1])[0][0], count: group.count }))
    .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
    .slice(0, TOP_AREAS);
};

export class ClientDriverFacetsService {
  private driverProfileRepo = new DriverProfileRepository();

  async facets(filters: DriverFacetsInput) {
    const [nationalTotal, total, typePool, areaPool, budgetPool] = await Promise.all([
      this.driverProfileRepo.countMatching({}),
      this.driverProfileRepo.countMatching(filters),
      this.driverProfileRepo.findFacetPool({ ...filters, driver_type: undefined }),
      this.driverProfileRepo.findFacetPool({ ...filters, city: undefined }),
      this.driverProfileRepo.findFacetPool({ ...filters, budget_max: undefined }),
    ]);

    const byType = Object.fromEntries(DRIVER_TYPES.map(type => [type, 0])) as Record<$Enums.DriverType, number>;
    for (const driver of typePool) if (driver.driver_type) byType[driver.driver_type] += 1;

    const suggestion = this.suggestBudget(filters.budget_max, total, budgetPool);

    return {
      national_total: nationalTotal,
      total,
      by_type: byType,
      by_area: byArea(areaPool),
      state_total: areaPool.length,
      without_budget: budgetPool.length,
      market: rateMarket(budgetPool.map(driver => driver.expected_monthly_rate)),
      suggested_budget_minor: suggestion?.budget ?? null,
      suggested_budget_count: suggestion?.count ?? null,
      currency: "NGN",
    };
  }

  // Only when the budget alone empties the results: the cheapest rate it excluded, rounded up to a whole 10,000 NGN.
  private suggestBudget(budgetMax: number | undefined, total: number, pool: PoolRow[]) {
    if (budgetMax === undefined || total > 0 || !pool.length) return null;

    const rates = pool.map(driver => driver.expected_monthly_rate).filter((rate): rate is number => rate !== null);
    if (!rates.length) return null;

    const budget = Math.ceil(Math.min(...rates) / BUDGET_STEP_MINOR) * BUDGET_STEP_MINOR;

    return { budget, count: pool.filter(driver => driver.expected_monthly_rate === null || driver.expected_monthly_rate <= budget).length };
  }
}
