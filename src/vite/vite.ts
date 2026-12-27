import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizePath } from 'vite';
import type { Logger, Plugin, ViteDevServer } from 'vite';
import { openMapFolder } from '../lib/map-folder/map-folder';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import { createEndpoint } from './endpoint';
import { watchMaps } from './map-watch';
import type { MapWatch } from './map-watch';
import { buildScript, mapModuleId, mapScript, pageHtml, workshopScript } from './page';
import { buildProblem, notesText, readProject } from './project';
import type { Project } from './project';
import { CHECK_MODULE, CHUNK_WARNING, EDITOR_MODULE, INDEX_FILE, MAP_MODULE, PAGE_SCRIPT, PLUGIN_NAME, PLUGIN_TEXT, TOKEN_BYTES, WORKSHOP_MODULE } from './vite.config';

interface Paths {
  readonly root: string;
  /** With forward slashes, as Vite names files. */
  readonly index: string;
  readonly folder: MapFolder;
}

/** Says what is wrong with the files, and says it once. */
function createReporter(logger: Logger): (project: Project) => void {
  let said = '';
  return ({ problems, warnings }) => {
    const wrong = notesText(problems, PLUGIN_TEXT.problem);
    const doubtful = notesText(warnings, PLUGIN_TEXT.warning);
    const text = `${wrong}\n${doubtful}`;
    if (text === said) return;
    const isFixed = said.trim() !== '' && text.trim() === '';
    said = text;
    if (wrong !== '') logger.error(wrong, { timestamp: true });
    if (doubtful !== '') logger.warn(doubtful, { timestamp: true });
    if (isFixed) logger.info(PLUGIN_TEXT.fixed, { timestamp: true });
  };
}

/**
 * Makes a site from a folder with `maps/*.json`. While it is worked on, the page has the editor and can save.
 * A build has the game and the maps, and nothing else.
 */
export function course(): Plugin {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  let paths: Paths | null = null;
  let isBuild = false;
  let built: Project | null = null;

  function here(): Paths {
    if (paths === null) throw new Error(`${PLUGIN_NAME} was asked for a file before Vite was ready.`);
    return paths;
  }

  async function serve(server: ViteDevServer): Promise<() => void> {
    const { root, index, folder } = here();
    const report = createReporter(server.config.logger);
    const check = async (): Promise<Project> => {
      const project = await readProject(root, folder);
      report(project);
      return project;
    };
    await check();
    const watch: MapWatch = await watchMaps(server, root, folder, async () => {
      // The title is in the script of the page.
      const script = await server.environments.client.moduleGraph.getModuleByUrl(PAGE_SCRIPT);
      if (script !== undefined) server.environments.client.moduleGraph.invalidateModule(script);
      await check();
    });
    const allowedHosts = server.config.server.allowedHosts ?? [];
    server.middlewares.use(
      createEndpoint({
        token,
        allowedHosts,
        folder,
        problems: async () => (await readProject(root, folder)).problems,
        onChange: (event, revision) => watch.tell(event, revision),
      }),
    );
    // After Vite has looked for files, and before it says that there is no page.
    return () => {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if ((path !== '/' && path !== `/${INDEX_FILE}`) || existsSync(index)) {
          next();
          return;
        }
        readProject(root, folder)
          .then(({ title }) => server.transformIndexHtml(`/${INDEX_FILE}`, pageHtml(title), request.originalUrl))
          .then((html) => {
            response.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-cache' });
            response.end(html);
          })
          .catch(next);
      });
    };
  }

  return {
    name: PLUGIN_NAME,
    enforce: 'pre',
    config: ({ server }, { command }) =>
      command === 'serve'
        ? {
            // Vite would find these only when the page asks for them, and load the page twice.
            optimizeDeps: { entries: [], include: [WORKSHOP_MODULE, EDITOR_MODULE, CHECK_MODULE] },
            // By itself Vite lets every other server on this computer read the page, and the token is in there.
            server: { cors: server?.cors ?? false },
          }
        : { build: { chunkSizeWarningLimit: CHUNK_WARNING } },
    configResolved: ({ root, command }) => {
      const path = resolve(root);
      paths = { root: path, index: normalizePath(resolve(path, INDEX_FILE)), folder: openMapFolder(path) };
      isBuild = command === 'build';
    },
    configureServer: serve,
    async buildStart() {
      if (!isBuild) return;
      const { root, folder } = here();
      built = await readProject(root, folder);
      const problem = buildProblem(built);
      if (problem !== null) this.error(problem);
      if (built.warnings.length > 0) this.warn(notesText(built.warnings, PLUGIN_TEXT.warning));
    },
    resolveId: (source) => {
      if (source === PAGE_SCRIPT || (isBuild && source.startsWith(MAP_MODULE))) return source;
      const { index } = here();
      return isBuild && normalizePath(source) === index && !existsSync(index) ? index : null;
    },
    async load(id) {
      const { root, index, folder } = here();
      if (id === PAGE_SCRIPT) {
        if (built !== null) return buildScript(built);
        return workshopScript(await readProject(root, folder), token);
      }
      if (built === null) return null;
      if (id === index && !existsSync(index)) return pageHtml(built.title);
      const map = id.startsWith(MAP_MODULE) ? built.maps.find((entry) => mapModuleId(entry.id) === id) : undefined;
      return map === undefined ? null : mapScript(map);
    },
  };
}
