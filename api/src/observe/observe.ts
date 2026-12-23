import { createObserveModule } from '@nestjs/observe';

// Nest's ConfigModule loads .env later than this file is imported, so read it here first.
// A missing file is fine: production sets real environment variables.
try { process.loadEnvFile(); } catch { /* no .env */ }

/** Reports only when both keys are present, so local runs and tests send nothing and print no warning. */
export const observe_enabled = Boolean(process.env.OBSERVE_APP_KEY && process.env.OBSERVE_APP_SECRET);

export const { ObserveModule, ObserveInstrument } = createObserveModule();
