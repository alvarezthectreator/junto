import { initializeDatabase } from './init.js';

const initializationKey = Symbol.for('wantuu.database.initialization');

export function ensureDatabaseInitialized() {
  if (!globalThis[initializationKey]) {
    globalThis[initializationKey] = initializeDatabase().catch((error) => {
      globalThis[initializationKey] = undefined;
      throw error;
    });
  }

  return globalThis[initializationKey];
}