import { z } from 'zod';

export const fitnessProfileSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(60),
  goal: z.enum(['strength', 'fitness', 'mobility']),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  preferredEquipmentIds: z.array(z.string().min(1).max(120)).max(100),
  timeBudgetMinutes: z.number().int().min(5).max(240),
});
export type FitnessProfile = z.infer<typeof fitnessProfileSchema>;
export const gymInputSchema = z.strictObject({ name: z.string().trim().min(1).max(120), location: z.string().trim().max(160) });
export const gymSchema = gymInputSchema.extend({ id: z.string().uuid(), joinCode: z.string().regex(/^[a-f0-9]{24}$/), createdAt: z.number() });
export type Gym = z.infer<typeof gymSchema>;
export const memberSchema = z.strictObject({ id: z.string().uuid(), profile: fitnessProfileSchema, joinedAt: z.number(), active: z.boolean() });
export type GymMember = z.infer<typeof memberSchema>;
