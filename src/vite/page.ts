import type { GoodMap } from '../lib/map-folder/check-maps';
import type { Project } from './project';
import { EDITOR_MODULE, GAME_MODULE, MAP_MODULE, PAGE_SCRIPT, WORKSHOP_MODULE } from './vite.config';

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHtml(text: string): string {
  return text.replaceAll(/[&<>"]/g, (letter) => ENTITIES[letter] ?? letter);
}

/** The page of a project that has no `index.html` of its own. */
export function pageHtml(title: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${escapeHtml(title)}</title>
    <link rel="icon" href="data:," />
  </head>
  <body>
    <script type="module" src="${PAGE_SCRIPT}"></script>
  </body>
</html>
`;
}

export function mapModuleId(id: string): string {
  return `${MAP_MODULE}${id}.js`;
}

/** The script of a build: the game and the maps. It names nothing that belongs to the editor. */
export function buildScript({ title, leaderboard, maps }: Pick<Project, 'title' | 'leaderboard' | 'maps'>): string {
  const entries = maps.map(({ id }) => `  [${JSON.stringify(id)}, () => import(${JSON.stringify(mapModuleId(id))})],`);
  return `import { playCourse } from ${JSON.stringify(GAME_MODULE)};
await playCourse(${JSON.stringify(title)}, [
${entries.join('\n')}
], ${JSON.stringify(leaderboard)});
`;
}

export function mapScript({ map }: GoodMap): string {
  // Browsers read a long text as JSON faster than as code.
  return `export default JSON.parse(${JSON.stringify(JSON.stringify(map))});\n`;
}

/** The script while the project is worked on: the editor, and the game one key away. */
export function workshopScript({ title, leaderboard }: Pick<Project, 'title' | 'leaderboard'>, token: string): string {
  return `import { startWorkshop } from ${JSON.stringify(WORKSHOP_MODULE)};
await startWorkshop({
  title: ${JSON.stringify(title)},
  leaderboard: ${JSON.stringify(leaderboard)},
  token: ${JSON.stringify(token)},
  push: import.meta.hot,
  loadEditor: () => import(${JSON.stringify(EDITOR_MODULE)}),
});
`;
}
