import { Logger } from '@nestjs/common';
import type { StorageService } from '../../storage/storage.service';
import type { StoredFile } from './footprint';

/** Best effort, after the commit: a storage hiccup must not bring the account back. */
export async function removeStoredFiles(storage: StorageService, files: StoredFile[], logger: Logger): Promise<void> {
  for (const f of files) {
    try {
      await storage.delete(f.key, f.visibility);
    } catch (err) {
      logger.warn(`Could not delete ${f.key} of a deleted account: ${(err as Error).message}`);
    }
  }
}
