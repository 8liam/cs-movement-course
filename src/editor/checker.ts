import type { LoadChecker } from '../lib/editor/person-check.types';

/**
 * The engine that answers "Can a person do it?", for every editor that is given no other one. This is the one
 * place it goes in, loaded when it is first used:
 *
 *     export const LOAD_CHECKER: LoadChecker | null = async () => (await import('../check/browser-checker')).createBrowserChecker();
 *
 * While it is null, the editor shows only what players have finished.
 */
export const LOAD_CHECKER: LoadChecker | null = null;
