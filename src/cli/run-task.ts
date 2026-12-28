import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InlineConfig } from 'vite';
import { z } from 'zod';
import { CONFIG_FILE } from '../lib/course-config/course-config.config';
import { openMapFolder } from '../lib/map-folder/map-folder';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';
import { PlainError } from './arguments';
import type { Wish } from './arguments';
import { BROKEN_PATH, CLI_TEXT, EXIT, PHYSICS_PACKAGE, VITE_CONFIG_FILES } from './cli.config';
import { OWN } from './own-package';
import { addText } from './package-manager';
import type { UsedManager } from './package-manager';

const packageSchema = z.object({ dependencies: z.record(z.string(), z.string()).optional() });

/** The physics that a project asks for, or null when it does not say. */
function askedPhysics(root: string): string | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    return packageSchema.parse(raw).dependencies?.[PHYSICS_PACKAGE] ?? null;
  } catch {
    return null;
  }
}

export interface TaskSurroundings {
  readonly root: string;
  readonly manager: UsedManager;
  readonly say: (text: string) => void;
}

/** Runs Vite on a project, which needs no settings of its own for that. */
export async function runTask({ task, port, open }: Extract<Wish, { do: 'task' }>, { root, manager, say }: TaskSurroundings): Promise<void> {
  if (![MAPS_FOLDER, CONFIG_FILE].some((name) => existsSync(join(root, name)))) {
    throw new PlainError(CLI_TEXT.noProject(task), EXIT.failed);
  }
  if (BROKEN_PATH.test(root)) throw new PlainError(CLI_TEXT.brokenPath(root), EXIT.failed);
  const asked = askedPhysics(root);
  if (asked !== null && asked !== OWN.physics) {
    say(CLI_TEXT.physics(asked, OWN.physics, addText(manager.name, `${PHYSICS_PACKAGE}@${OWN.physics}`)));
  }

  // Only now, so that making a project works where Vite is not installed.
  const [{ build, createServer, preview }, { course }, { buildProblem, readProject }] = await Promise.all([
    import('vite'),
    import('../vite/vite'),
    import('../vite/project'),
  ]);
  const hasOwnConfig = VITE_CONFIG_FILES.some((name) => existsSync(join(root, name)));
  const place = { open, ...(port === undefined ? {} : { port, strictPort: true }) };
  const config: InlineConfig = { root, plugins: hasOwnConfig ? [] : [course()], server: place, preview: place };

  switch (task) {
    case 'dev': {
      const server = await createServer(config);
      await server.listen();
      say(`\n${CLI_TEXT.editor}\n`);
      server.printUrls();
      return;
    }
    case 'build': {
      const problem = buildProblem(await readProject(root, openMapFolder(root)));
      if (problem !== null) throw new PlainError(problem, EXIT.failed);
      await build(config);
      return;
    }
    case 'preview': {
      if (!hasOwnConfig && !existsSync(join(root, 'dist'))) throw new PlainError(CLI_TEXT.noBuild, EXIT.failed);
      const server = await preview(config);
      server.printUrls();
    }
  }
}
