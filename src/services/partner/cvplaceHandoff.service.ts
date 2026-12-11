import { ConflictError } from "../../helper/errors";
import { generateGoogleVerificationToken } from "../../helper/generateToken";
import { DriverProfileRepository } from "../../repositories/driver/driverProfile.repository";
import { WorkExperienceRepository } from "../../repositories/driver/workExperience.repository";
import { WalletRepository } from "../../repositories/earnings/wallet.repository";
import { UserRepository } from "../../repositories/user/user.repository";
import type { CvplaceHandoffInput } from "../../utils/types/partnerValidatorSchema";
import { ActivityService } from "../shared/activity.service";

export class CvplaceHandoffService {
  private userRepo = new UserRepository();
  private driverProfileRepo = new DriverProfileRepository();
  private workExperienceRepo = new WorkExperienceRepository();
  private walletRepo = new WalletRepository();
  private activityService = new ActivityService();

  async handoff(data: CvplaceHandoffInput) {
    const signinUrl = `${process.env.CLIENT_URL}/driver/auth/signin`;
    const existing = await this.userRepo.findByEmail(data.email);

    // An existing account is never signed into on CVplace's word: the person signs in themselves.
    if (existing) {
      if (existing.role !== "DRIVER") throw new ConflictError("This email already belongs to a Haya Drivers account that is not a driver account");
      return { status: "existing" as const, signin_url: signinUrl };
    }

    const user = await this.userRepo.createUser({
      email: data.email,
      first_name: data.first_name,
      last_name: data.last_name ?? null,
      phone_no: data.phone_no ?? null,
      state_of_residence: data.state ?? null,
      city: data.city ?? null,
      country: "Nigeria",
      role: "DRIVER",
      has_validated_email: true,
      terms_accepted_at: new Date(),
    });

    const profile = await this.driverProfileRepo.create({
      userId: user.id,
      years_of_experience: data.years_of_experience ?? null,
      languages: data.languages,
      language_count: data.languages.length || null,
    });
    await this.walletRepo.ensureForUser(user.id);

    if (data.work_experiences.length) {
      await this.workExperienceRepo.replaceForDriver(
        profile.id,
        data.work_experiences.map(entry => ({ ...entry, ended_at: entry.is_current ? null : (entry.ended_at ?? null) })),
      );
    }

    await this.activityService.record(user.id, "ACCOUNT_CREATED", "Account created", "Moved from CVplace");

    return { status: "created" as const, signin_url: `${signinUrl}?token=${generateGoogleVerificationToken({ id: user.id, role: user.role })}` };
  }
}
