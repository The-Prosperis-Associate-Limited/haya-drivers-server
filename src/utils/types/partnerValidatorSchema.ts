import z from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const cvplaceHandoffSchema = z.object({
  email: z.string().trim().toLowerCase().email("A valid email is required"),
  first_name: z.string().trim().min(1, "First name is required").max(60),
  last_name: optionalText(60),
  phone_no: optionalText(20),
  state: optionalText(60),
  city: optionalText(80),
  years_of_experience: z.number().int().min(0).max(60).nullable().optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  work_experiences: z
    .array(
      z.object({
        employer: z.string().trim().min(1).max(120),
        job_title: z.string().trim().min(1).max(80),
        started_at: z.coerce.date(),
        ended_at: z.coerce.date().nullable().optional(),
        is_current: z.boolean().default(false),
      }),
    )
    .max(15)
    .default([]),
  accepted_terms: z.literal(true, { errorMap: () => ({ message: "The driver must accept the terms" }) }),
});

export type CvplaceHandoffInput = z.infer<typeof cvplaceHandoffSchema>;
