export const STORAGE_KEY = 'cs-movement-course.v1';

export const TICK_RATES = [64, 128] as const;
export const DEFAULT_TICK_RATE = 128;
export const SENSITIVITY_RANGE = { min: 0.1, max: 8, step: 0.05 } as const;
export const FOV_RANGE = { min: 70, max: 120, step: 1 } as const;
