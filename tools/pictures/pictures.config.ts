/** Only exists in the browser that draws. Every request is answered here, and none goes out. */
export const SITE = 'http://pictures.localhost';
/** Software where there is no graphics card, as on the machines of GitHub. */
export const BROWSER_ARGS = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
/** Milliseconds for one picture. */
export const DRAW_TIMEOUT = 60_000;
export const MAP_ENDING = '.json';
export const PICTURE_ENDING = '.jpg';
export const PAGE = '<!doctype html><meta charset="utf-8"><title>Pictures</title><link rel="stylesheet" href="/page.css"><script type="module" src="/page.js"></script>';
export const USAGE = 'node tools/pictures/run.ts <folder of maps> <folder for pictures> [name of a map, like 8liam/first-hops]...';
/** A browser that is installed, like `chrome`, instead of the one of Playwright. */
export const CHANNEL_VARIABLE = 'PICTURE_BROWSER';
