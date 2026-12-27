import { dependencies, engines, peerDependencies, version } from '../../package.json';
import { PHYSICS_PACKAGE } from './cli.config';

/** What this copy of the package says about itself. A new project gets its versions from here. */
export const OWN = {
  version,
  node: engines.node,
  vite: peerDependencies.vite,
  /**
   * The exact physics this version was tested with. It is not the newest there is: replays and the hashes of
   * maps depend on it, and the game takes the copy that this package asks for in any case.
   */
  physics: dependencies[PHYSICS_PACKAGE],
} as const;
