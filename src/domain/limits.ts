// Shared by the forms and backup validation. Repeat slots are zero-based.
export const limits = {
  taskTitle: 120,
  notes: 2000,
  plannedMinutes: 1440,
  weeklyCount: 99,
  categoryName: 8,
  goalTitle: 40,
  goalUnit: 6,
} as const
