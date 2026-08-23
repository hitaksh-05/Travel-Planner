import { z } from 'zod';

export const RegisterSchema = z
  .object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().email('Please enter a valid email address').toLowerCase().trim(),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters')
      .max(100, 'Password cannot exceed 100 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export const LoginSchema = z.object({
  email: z.string().email('Please enter a valid email address').toLowerCase().trim(),
  password: z.string().min(1, 'Password is required'),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address').toLowerCase().trim(),
});

export const ResetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Token is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export const TripStopInputSchema = z.object({
  id: z.string().optional(),
  cityId: z.string().min(1, 'City ID is required'),
  order: z.number().int().default(1),
  startDate: z.string().optional().default(''),
  endDate: z.string().optional().default(''),
  durationDays: z.number().int().min(1).default(3),
});

export const TripActivityInputSchema = z.object({
  id: z.string().optional(),
  activityId: z.string().optional(),
  customName: z.string().optional(),
  stopId: z.string().optional(),
  dayIndex: z.number().int().min(1).default(1),
  timeSlot: z.string().default('10:00'),
  durationMinutes: z.number().default(120),
  cost: z.number().min(0).default(0),
  category: z.string().default('Sightseeing'),
  completed: z.boolean().default(false),
  notes: z.string().optional().default(''),
});

export const TripExpenseInputSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1, 'Expense title is required'),
  category: z.enum(['Transport', 'Accommodation', 'Activities', 'Food', 'Miscellaneous']),
  amount: z.number().min(0, 'Amount must be non-negative'),
  date: z.string().optional().default(''),
});

export const CreateTripSchema = z.object({
  name: z.string().min(1, 'Trip name is required').max(120),
  description: z.string().optional().default('Personal multi-city itinerary.'),
  coverImage: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  budget: z.number().min(0).default(50000),
  isPublic: z.boolean().optional().default(false),
  stops: z.array(TripStopInputSchema).optional().default([]),
  activities: z.array(TripActivityInputSchema).optional().default([]),
  customExpenses: z.array(TripExpenseInputSchema).optional().default([]),
});

export const UpdateTripSchema = CreateTripSchema.partial();

export const UpdateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  profileImage: z.union([
    z.string().url(),
    z.string().regex(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/, 'Invalid image data'),
    z.literal(''),
  ]).optional(),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  language: z.string().optional(),
  savedDestinations: z
    .array(
      z.object({
        cityId: z.string(),
        addedAt: z.string().or(z.date()).optional(),
      })
    )
    .optional(),
  savedItineraries: z.array(z.string().min(1)).optional(),
});
