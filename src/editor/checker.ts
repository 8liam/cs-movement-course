import { createBrowserChecker } from '../check/browser-checker';
import type { LoadChecker } from '../lib/editor/person-check.types';

/** The engine that answers "Can a person do it?", for every editor that is given no other one. Its threads start with the first check. */
export const LOAD_CHECKER: LoadChecker = async () => createBrowserChecker();
