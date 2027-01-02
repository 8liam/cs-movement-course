import type { ImportPlan } from './vmf.types.ts';

export const USAGE = 'node tools/vmf/run.ts <folder of maps in the VMF format> [id of a map]...';
/** Maps that came from elsewhere, apart from those of this project. */
export const MAPS_FOLDER = 'fixtures/imported';
export const VMF_ENDING = '.vmf';
export const MAP_ENDING = '.json';

/** Corners are kept to this many parts of a unit, which takes the noise of the sums out of them. */
export const CORNER_STEPS = 10_000;
/** Two corners of one solid that are closer than this are the same one. */
export const SAME_CORNER = 0.01;
/** So far outside of a plane a corner still lies on it. */
export const ON_PLANE = 0.01;
/** Three planes that are closer to parallel than this meet nowhere. */
export const LEAST_SPREAD = 1e-6;

/** Brushes that players never touch: the compiler takes them out. */
export const NOT_SOLID = /^tools\/tools(?:skip|hint|trigger|areaportal|occluder|origin)$/;
/** The sky stops players, and so do clips, but nobody sees them as a wall. */
export const SEE_THROUGH = /^tools\/tools(?:skybox|skybox2d|playerclip|clip|invisible)$|glass/;
/** Sides that nobody gets to see. They say nothing about how the rest of a solid looks. */
export const NO_DRAW = 'tools/toolsnodraw';

/** Entities with solids in them that are walls and floors like any other. */
export const SOLID_ENTITIES: readonly string[] = ['func_detail'];
/** What these do is light, sound, a picture or a camera, so leaving them out changes no run. */
export const ONLY_LOOKS = /^(?:light(?:_.*)?|env_.*|info_overlay|info_player_(?:terrorist|counterterrorist|start)|point_viewcontrol|info_target|info_teleport_destination|filter_damage_type)$/;
/** An output that a trigger may have without changing a run: there is no damage from falls here. */
export const HARMLESS_OUTPUT = /,SetDamageFilter,/;
export const PROPS = /^prop_static$/;

/**
 * A VMF has no clock in it, because servers keep the zones themselves. So start, finish and stages are given here, in
 * the coordinates of the VMF. They cover the floor that the map has for them.
 */
export const IMPORTS: readonly ImportPlan[] = [
  {
    id: 'bhop-tran', source: 'bhop_tran', title: 'bhop_tran', author: 'pcpie', home: 'yes',
    start: { min: [-128, -256, 64], max: [192, 256, 192] },
    finish: { min: [8832, 832, -1728], max: [9024, 1024, -1600] },
  },
  {
    id: 'bhop-atom', source: 'bhop_atom', title: 'bhop_atom', author: 'pcpie', home: 'atom',
    start: { min: [1920, -9152, 0], max: [2176, -8960, 128] },
    finish: { min: [3840, -1728, 0], max: [4352, -1216, 144] },
  },
  {
    id: 'bhop-overline', source: 'bhop_overline', title: 'bhop_overline', author: 'pcpie', home: 'bhop_overline',
    start: { min: [1960, 5072, 64], max: [2856, 5456, 192] },
    finish: { min: [464, -11992, -1472], max: [848, -11608, -1344] },
  },
  {
    id: 'bhop-szaq2', source: 'bhop_szaq2', title: 'bhop_szaq2', author: 'pcpie', home: '1',
    start: { min: [-256, -48, 424], max: [-104, 192, 552] },
    finish: { min: [6976, -1152, 384], max: [7096, -912, 512] },
  },
];
