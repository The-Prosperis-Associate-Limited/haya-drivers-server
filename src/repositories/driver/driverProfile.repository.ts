import type { $Enums, Prisma } from "../../generated/prisma/client";
import { prisma } from "../../helper/prisma";

export type DriverSearchSort = "best" | "rate_low" | "rate_high" | "experience";

export interface DriverSearchFilters {
  driver_type?: $Enums.DriverType;
  licence_class?: $Enums.LicenceClass;
  country?: string;
  state?: string;
  city?: string;
  budget_min?: number;
  budget_max?: number;
  min_trust_score?: number;
  search?: string;
  approved_since?: Date;
}

const SEARCH_ORDER: Record<DriverSearchSort, Prisma.DriverProfileOrderByWithRelationInput[]> = {
  best: [{ trust_score: "desc" }],
  rate_low: [{ expected_monthly_rate: { sort: "asc", nulls: "last" } }, { trust_score: "desc" }],
  rate_high: [{ expected_monthly_rate: { sort: "desc", nulls: "last" } }, { trust_score: "desc" }],
  experience: [{ years_of_experience: { sort: "desc", nulls: "last" } }, { trust_score: "desc" }],
};

export const driverSearchWhere = (filters: DriverSearchFilters): Prisma.DriverProfileWhereInput => {
  const { driver_type, licence_class, country, state, city, budget_min, budget_max, min_trust_score, search, approved_since } = filters;
  const user: Prisma.UserWhereInput = { account_status: "ACTIVE" };

  if (country) user.country = country;
  if (state) user.state_of_residence = state;
  if (city) user.city = { equals: city, mode: "insensitive" };
  if (search) user.OR = [{ first_name: { contains: search, mode: "insensitive" } }, { last_name: { contains: search, mode: "insensitive" } }];
  if (approved_since) user.driver_verification = { is: { status: "APPROVED", reviewed_at: { gt: approved_since } } };

  return {
    verification_status: "APPROVED",
    is_discoverable: true,
    open_to_work: true,
    user,
    ...(driver_type && { driver_type }),
    ...(licence_class && { licence_classes: { has: licence_class } }),
    ...(min_trust_score && { trust_score: { gte: min_trust_score } }),
    // An unknown rate is not an unaffordable one, so a driver without a rate passes every budget.
    ...((budget_min !== undefined || budget_max !== undefined) && {
      OR: [{ expected_monthly_rate: null }, { expected_monthly_rate: { ...(budget_min !== undefined && { gte: budget_min }), ...(budget_max !== undefined && { lte: budget_max }) } }],
    }),
  };
};

export class DriverProfileRepository {
  async create(data: Prisma.DriverProfileUncheckedCreateInput) {
    return prisma.driverProfile.create({ data });
  }

  async findByUserId(userId: string, select?: Prisma.DriverProfileSelect) {
    return prisma.driverProfile.findUnique({ where: { userId }, select });
  }

  async findByReferralCode(referral_code: string) {
    return prisma.driverProfile.findUnique({
      where: { referral_code },
      select: { userId: true, user: { select: { id: true, first_name: true, last_name: true, role: true, account_status: true, anonymised_at: true, createdAt: true } } },
    });
  }

  // Only fills an empty slot, so two first visits racing cannot hand the driver two different codes.
  async claimReferralCode(userId: string, referral_code: string) {
    const { count } = await prisma.driverProfile.updateMany({ where: { userId, referral_code: null }, data: { referral_code } });

    return count === 1;
  }

  async userIdsWithLicence(license_number: string, excludeUserId: string) {
    const rows = await prisma.driverProfile.findMany({
      where: { license_number: { equals: license_number, mode: "insensitive" }, userId: { not: excludeUserId } },
      select: { userId: true },
    });

    return rows.map(row => row.userId);
  }

  async findByUserIdWithUserState(userId: string) {
    return prisma.driverProfile.findUnique({
      where: { userId },
      select: { trust_score: true, verification_status: true, user: { select: { state_of_residence: true } } },
    });
  }

  async findByUserIdWithRelations(userId: string) {
    return prisma.driverProfile.findUnique({
      where: { userId },
      include: {
        work_experiences: { orderBy: { started_at: "desc" } },
        guarantors: { orderBy: { createdAt: "asc" } },
        reference: true,
        user: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            phone_no: true,
            profile_pic: true,
            bio: true,
            gender: true,
            date_of_birth: true,
            marital_status: true,
            country: true,
            state_of_residence: true,
            city: true,
            address: true,
          },
        },
      },
    });
  }

  async upsertByUserId(userId: string, data: Prisma.DriverProfileUncheckedUpdateInput) {
    return prisma.driverProfile.upsert({
      where: { userId },
      create: { ...(data as Prisma.DriverProfileUncheckedCreateInput), userId },
      update: data,
    });
  }

  async update(userId: string, data: Prisma.DriverProfileUncheckedUpdateInput) {
    return prisma.driverProfile.update({ where: { userId }, data });
  }

  async setVerificationStatus(userId: string, status: $Enums.DriverVerificationStatus) {
    // is_discoverable rides on the status: an unverified driver is never
    // surfaced to a client, and a rejected one drops out of search immediately.
    return prisma.driverProfile.update({
      where: { userId },
      data: { verification_status: status, is_discoverable: status === "APPROVED" },
      select: { id: true, userId: true, verification_status: true, is_discoverable: true },
    });
  }

  async setTrustScore(userId: string, trust_score: number) {
    return prisma.driverProfile.update({
      where: { userId },
      data: { trust_score },
      select: { userId: true, trust_score: true },
    });
  }

  async search(params: DriverSearchFilters & { page: number; limit: number; sort?: DriverSearchSort }) {
    const { page, limit, sort = "best", ...filters } = params;
    const where = driverSearchWhere(filters);

    const [drivers, total] = await Promise.all([
      prisma.driverProfile.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: SEARCH_ORDER[sort],
        include: {
          user: { select: { id: true, first_name: true, last_name: true, profile_pic: true, country: true, state_of_residence: true, city: true } },
        },
      }),
      prisma.driverProfile.count({ where }),
    ]);

    return { drivers, total };
  }

  async countMatching(filters: DriverSearchFilters) {
    return prisma.driverProfile.count({ where: driverSearchWhere(filters) });
  }

  async findFacetPool(filters: DriverSearchFilters) {
    return prisma.driverProfile.findMany({
      where: driverSearchWhere(filters),
      take: 5000,
      select: { userId: true, driver_type: true, expected_monthly_rate: true, user: { select: { city: true } } },
    });
  }

  async findMatchingIds(filters: DriverSearchFilters) {
    const rows = await prisma.driverProfile.findMany({ where: driverSearchWhere(filters), take: 5000, select: { userId: true } });

    return rows.map(row => row.userId);
  }

  async findApprovedSince(filters: DriverSearchFilters, since: Date) {
    return prisma.driverProfile.findMany({
      where: driverSearchWhere({ ...filters, approved_since: since }),
      orderBy: { trust_score: "desc" },
      take: 50,
      select: { userId: true, driver_type: true, user: { select: { first_name: true, city: true, state_of_residence: true } } },
    });
  }

  async findMatchPool(params: { places: string[]; driverTypes?: $Enums.DriverType[] }) {
    const { places, driverTypes } = params;

    return prisma.driverProfile.findMany({
      where: {
        verification_status: "APPROVED",
        is_discoverable: true,
        open_to_work: true,
        user: {
          account_status: "ACTIVE",
          ...(places.length && {
            OR: places.flatMap(place => [{ state_of_residence: { contains: place, mode: "insensitive" as const } }, { city: { contains: place, mode: "insensitive" as const } }]),
          }),
        },
        ...(driverTypes?.length && { driver_type: { in: driverTypes } }),
      },
      orderBy: { trust_score: "desc" },
      take: 2000,
      select: {
        userId: true,
        trust_score: true,
        expected_monthly_rate: true,
        driver_type: true,
        years_of_experience: true,
        user: { select: { first_name: true, last_name: true, city: true, state_of_residence: true, profile_pic: true } },
      },
    });
  }

  async findExpiringLicences(before: Date) {
    return prisma.driverProfile.findMany({
      where: { license_expires_at: { lte: before, gte: new Date() } },
      include: { user: { select: { id: true, email: true, first_name: true } } },
    });
  }

  async findApprovedIds() {
    return prisma.driverProfile.findMany({
      where: { verification_status: "APPROVED" },
      select: { userId: true },
    });
  }

  /*
    The "more trusted than X% of drivers in Lagos" line. Scoped to approved
    drivers in the same state, because a percentile against unverified accounts
    would flatter every verified driver into the high nineties.
  */
  async trustScorePercentile(userId: string, trust_score: number, state: string | null) {
    const where: Prisma.DriverProfileWhereInput = {
      verification_status: "APPROVED",
      userId: { not: userId },
      ...(state && { user: { state_of_residence: state } }),
    };

    const [total, below] = await Promise.all([prisma.driverProfile.count({ where }), prisma.driverProfile.count({ where: { ...where, trust_score: { lt: trust_score } } })]);

    if (!total) return null;

    return Math.round((below / total) * 100);
  }

  async countByStatus(status: $Enums.DriverVerificationStatus) {
    return prisma.driverProfile.count({ where: { verification_status: status } });
  }

  async findDocumentsOverdue(now: Date) {
    return prisma.driverProfile.findMany({
      where: { verification_status: "APPROVED", documents_due_at: { lte: now } },
      select: { userId: true, documents_due_at: true, user: { select: { email: true, first_name: true, last_name: true } } },
    });
  }

  async findWithoutDocumentsNotice() {
    return prisma.driverProfile.findMany({
      where: { documents_notice_sent_at: null, user: { has_validated_email: true, account_status: "ACTIVE", anonymised_at: null } },
      select: { userId: true, verification_status: true, documents_due_at: true, user: { select: { email: true, first_name: true, documents: { select: { type: true, status: true } } } } },
    });
  }

  async findOnboardingReminderCandidates(signedUpAfter: Date, maxSent: number) {
    return prisma.driverProfile.findMany({
      where: {
        verification_status: "UNSUBMITTED",
        onboarding_reminders_sent: { lt: maxSent },
        user: { has_validated_email: true, account_status: "ACTIVE", anonymised_at: null, createdAt: { gte: signedUpAfter } },
      },
      select: {
        userId: true,
        onboarding_step: true,
        onboarding_reminders_sent: true,
        user: { select: { email: true, first_name: true, createdAt: true, documents: { select: { type: true, status: true } } } },
      },
    });
  }

  async findDocumentsReminderCandidates(remindedBefore: Date) {
    return prisma.driverProfile.findMany({
      where: {
        verification_status: "APPROVED",
        documents_due_at: { gt: new Date() },
        documents_notice_sent_at: { lte: remindedBefore },
        OR: [{ last_documents_reminder_at: null }, { last_documents_reminder_at: { lte: remindedBefore } }],
        user: { account_status: "ACTIVE", anonymised_at: null },
      },
      select: { userId: true, documents_due_at: true, user: { select: { email: true, first_name: true } } },
    });
  }
}
