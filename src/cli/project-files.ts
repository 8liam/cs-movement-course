import { CONFIG_FILE } from '../lib/course-config/course-config.config';
import { emptyMap } from '../lib/map-file/empty-map';
import { writeMap } from '../lib/map-file/write-map';
import { MAPS_FOLDER, MAP_EXTENSION, TRASH_FOLDER } from '../lib/map-folder/map-folder.config';
import type { Mode } from '../lib/room/room.types';
import { COMMAND, PHYSICS_PACKAGE, TASKS } from './cli.config';
import { OWN } from './own-package';
import { addText, runText } from './package-manager';
import type { UsedManager } from './package-manager';

export interface ProjectPlan {
  /** Of the package and the first map. */
  readonly slug: string;
  readonly title: string;
  readonly mode: Mode;
  readonly manager: UsedManager;
  /** Where the package comes from: an exact version, or a packed file. */
  readonly spec: string;
}

const IGNORED = ['node_modules/', 'dist/', `${MAPS_FOLDER}/${TRASH_FOLDER}/`, '.vercel/', '.DS_Store', '*.log', '.env*'];

function packageJson({ slug, spec }: ProjectPlan): string {
  const content = {
    name: slug,
    version: '1.0.0',
    private: true,
    type: 'module',
    scripts: Object.fromEntries(TASKS.map((task) => [task, `${COMMAND} ${task}`])),
    // Vercel looks for vite in this list to know how to build a project.
    dependencies: { [PHYSICS_PACKAGE]: OWN.physics, [COMMAND]: spec, vite: OWN.vite },
    engines: { node: OWN.node },
  };
  return `${JSON.stringify(content, null, 2)}\n`;
}

function configFile({ title }: ProjectPlan): string {
  return `import { defineCourse } from "${COMMAND}";

export default defineCourse({
  title: ${JSON.stringify(title)},
});
`;
}

/** A version of npm moves to the latest one. Any other place is asked again. */
function latestOf(spec: string): string {
  return /^\d/.test(spec) ? `${COMMAND}@latest` : spec;
}

function readme({ slug, title, spec, manager: { name } }: ProjectPlan): string {
  return `# ${title.replaceAll(/([\\`*_[\]<>#])/g, '\\$1')}

A movement map for the browser, made with [cs-movement-course](https://github.com/8liam/cs-movement-course).

## Work on the map

You need [Node](https://nodejs.org) 22.18 or newer. Type this in the folder of the project:

\`\`\`sh
${name} install
${runText(name, 'dev')}
\`\`\`

Open the address it prints, in a browser on the same computer. F2 changes between the editor and the game. Ctrl+C in the terminal stops it.

Your map is the file \`${MAPS_FOLDER}/${slug}${MAP_EXTENSION}\`. A map you remove goes to \`${MAPS_FOLDER}/${TRASH_FOLDER}/\`, and you can move it back from there.

## Can it be done?

Press B in the editor, then "Check it". A bot looks for a way to the finish that a hand could do, and you can watch what it found. That may be a skip you did not mean. When it finds nothing, a person may still do it.

## Add a second map

Put another file into \`${MAPS_FOLDER}/\`, for example a copy with a new name like \`second${MAP_EXTENSION}\`. Names have lower case letters, digits and hyphens. With two maps or more, players start in a hub with a door to each. To edit it, add its name to the address: \`/#second\`.

The name of the site is in \`${CONFIG_FILE}\`.

## Put it online

The free plan of [Vercel](https://vercel.com) is enough, and there is nothing to set up.

1. Make an empty repository on [GitHub](https://github.com/new). Then type this in the folder of the project, with the address of your repository:

   \`\`\`sh
   git add .
   git commit -m "My first map"
   git branch -M main
   git remote add origin https://github.com/you/${slug}.git
   git push -u origin main
   \`\`\`

2. In Vercel, choose Add New, then Project, and pick the repository.
3. Press Deploy.

Every push puts the new version online. To see the finished site on your own computer first, type \`${runText(name, 'build')}\` and then \`${runText(name, 'preview')}\`.

## Leaderboard

Your site shows the best runs of each map that is in [cs-movement-maps](https://github.com/8liam/cs-movement-maps). Send the file of your map there as a pull request, in a folder with your name on GitHub in lower case (\`maps/your-name/my-map.json\`), and it gets a board. To update the map, send the changed file in the same way. When it plays in another way, it is a new version with an empty board, and the runs on the old one no longer count. Players need a GitHub account to send a run.

## Update

\`\`\`sh
${addText(name, latestOf(spec))}
\`\`\`

If the new version has other physics, \`${runText(name, 'dev')}\` prints one more command to type. New physics can change how a map plays, so play it once before you put it online. Best times and ghosts belong to one version of the game, so they can start again after an update.
`;
}

/** Every file of a new project, by its place in the folder. */
export function projectFiles(plan: ProjectPlan): ReadonlyMap<string, string> {
  const { slug, title, mode, manager } = plan;
  const files = new Map([
    ['package.json', packageJson(plan)],
    [CONFIG_FILE, configFile(plan)],
    [`${MAPS_FOLDER}/${slug}${MAP_EXTENSION}`, writeMap({ ...emptyMap(mode), title })],
    ['README.md', readme(plan)],
    ['.gitignore', `${IGNORED.join('\n')}\n`],
  ]);
  // Without a folder of packages there is nothing for Vite to serve.
  if (manager.name === 'yarn' && manager.major > 1) {
    files.set('.yarnrc.yml', 'nodeLinker: node-modules\n');
    files.set('.gitignore', `${[...IGNORED, '.yarn/cache/', '.yarn/install-state.gz'].join('\n')}\n`);
  }
  return files;
}
