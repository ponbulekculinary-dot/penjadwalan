import { z } from "zod";
const member = z.string().min(1).max(64),
  month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  date = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((x) => {
      const d = new Date(x + "T12:00:00Z");
      return !isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === x;
    });
export const inputSchemas: Record<string, z.ZodType> = {
  "/api/schedule/plan": schedulePlanInput(),
  "/api/availability-submission": z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("month_off"),
      month,
      note: z.string().max(500),
    }),
    z.object({
      kind: z.literal("weekly"),
      month,
      note: z.string().max(500),
      rules: z
        .array(
          z.object({
            date,
            mode: z.enum(["off", "limited"]),
            services: z
              .array(
                z.object({
                  location: z.enum(["MOI", "Tamsir"]),
                  service: z.enum(["IR 1", "IR 2", "IR 3", "IR 4"]),
                }),
              )
              .max(7),
          }),
        )
        .min(1)
        .max(5),
    }),
  ]),
  "/api/service-rules": z
    .object({
      period: z.enum(["month", "week", "session"]),
      intent: z.enum(["only", "prefer", "unavailable"]),
      month: month.optional(),
      dates: z
        .array(date)
        .min(1)
        .max(31)
        .refine((x) => new Set(x).size === x.length)
        .optional(),
      location: z.enum(["", "MOI", "Tamsir"]).optional(),
      services: z
        .array(
          z.object({
            location: z.enum(["MOI", "Tamsir"]),
            service: z.enum(["IR 1", "IR 2", "IR 3", "IR 4"]),
          }),
        )
        .min(1)
        .max(7),
      note: z.string().max(500).optional(),
    })
    .refine((x) => (x.period === "month" ? !!x.month : !!x.dates)),
  "/api/dues": z.object({
    member,
    periods: z
      .array(month)
      .max(120)
      .refine((x) => new Set(x).size === x.length),
  }),
  "/api/generation-members": z.object({ member, active: z.boolean() }),
  "/api/leave-dates": z.object({
    dates: z
      .array(date)
      .min(1)
      .max(31)
      .refine((x) => new Set(x).size === x.length),
    note: z.string().max(500).optional(),
  }),
  "/api/exchanges": z.object({ date, note: z.string().trim().min(1).max(500) }),
  "/api/password": z.object({
    current: z.string().min(1).max(256),
    next: z.string().min(8).max(256),
  }),
  "/api/request": z.object({
    date,
    location: z.enum(["MOI", "Tamsir"]),
    service: z.enum(["IR 1", "IR 2", "IR 3", "IR 4"]),
    note: z.string().max(500).optional(),
  }),
  "/api/availability": z
    .object({
      kind: z.enum(["day", "month_off", "month_services", "month_morning"]),
      id: z.number().int().positive().optional(),
      date: date.optional(),
      month: month.optional(),
      services: z
        .array(
          z.object({
            location: z.enum(["MOI", "Tamsir"]),
            service: z.enum(["IR 1", "IR 2", "IR 3", "IR 4"]),
          }),
        )
        .max(7)
        .optional(),
      location: z.string().max(30).optional(),
      note: z.string().max(500).optional(),
    })
    .refine((x) => (x.kind === "day" ? !!x.date : !!x.month)),
  "/api/delete": z.object({
    kind: z.enum(["availability", "request"]),
    id: z.number().int().positive(),
  }),
};
export const scheduleInput = z
  .object({
    month,
    revision: z.number().int().nonnegative(),
    availabilityRevision: z.number().int().nonnegative(),
  })
  .passthrough();

function schedulePlanInput() {
  return z.object({
    month,
    revision: z.number().int().nonnegative(),
    availabilityRevision: z.number().int().nonnegative(),
    changes: z
      .array(
        z.object({
          index: z.number().int().nonnegative(),
          member: member.nullable(),
        }),
      )
      .min(1)
      .max(200),
    scope: z.object({
      date,
      location: z.enum(["MOI", "Tamsir"]),
      service: z.enum(["IR 1", "IR 2", "IR 3", "IR 4"]),
    }).optional(),
    acknowledgeTravel: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  });
}
