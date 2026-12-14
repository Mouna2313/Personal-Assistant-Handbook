import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

/**
 * The folder of screens the backend serves: FRONTEND_DIR when set (the deployed image points it at the
 * new app's built files), otherwise the original screens in legacy-frontend.
 */
export const SCREENS_DIR = resolve(process.env.FRONTEND_DIR || join(process.cwd(), '..', 'legacy-frontend'));

/**
 * Hashes of the small scripts the new app puts inside its pages, written by its static build.
 * The Content-Security-Policy allows exactly these. Empty for the original screens, which have none.
 */
export function inlineScriptHashes(): string[] {
  const file = join(SCREENS_DIR, 'csp-hashes.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as string[]) : [];
}
