import type { MapZone, PartType } from '../map-file/map-file.types';
import type { ChoiceField, Field, NumberField, NumbersField, TextField } from './fields.types';

const XYZ = ['X', 'Y', 'Z'] as const;
const DEGREES = 'degrees';

const NAME: TextField = { type: 'text', path: 'name', label: 'Name', isOptional: true, note: 'Only for you. Players never see it.' };
const ID: TextField = { type: 'text', path: 'id', label: 'Id', note: 'Lower case letters, digits and hyphens. Each one is used once in a map.' };

const CORNERS: readonly NumbersField[] = [
  { type: 'numbers', path: 'place', label: 'Place', names: XYZ, note: 'The corner with the lowest numbers. All of it moves along.' },
  { type: 'numbers', path: 'size', label: 'Size', names: XYZ, note: 'The corner above stays, and the other one moves.' },
  { type: 'numbers', path: 'min', label: 'From', names: XYZ, note: 'The corner with the lowest numbers. The other one stays.' },
  { type: 'numbers', path: 'max', label: 'To', names: XYZ, note: 'The corner with the highest numbers. The other one stays.' },
];
const PLACE: NumbersField = { type: 'numbers', path: 'at', label: 'Place', names: XYZ };
const YAW: NumberField = {
  type: 'number', path: 'yaw', label: 'Turn', unit: DEGREES, step: 15, fallback: '0',
  note: 'To the left, seen from above. Quarter turns are exact.',
};
const SURFACE: ChoiceField = {
  type: 'choice', path: 'surface', label: 'Paint', fallback: 'block', note: 'Only a look. What is steep always looks like a surf ramp.',
  options: [
    { value: 'block', label: 'Block' },
    { value: 'floor', label: 'Floor' },
    { value: 'wall', label: 'Wall' },
    { value: 'start', label: 'Start' },
    { value: 'goal', label: 'Goal' },
    { value: 'glass', label: 'Glass' },
  ],
};
const RISE: ChoiceField = {
  type: 'choice', path: 'rise', label: 'Highest at', note: 'The side with the full height.',
  options: [
    { value: 'north', label: 'North, -Z' },
    { value: 'south', label: 'South, +Z' },
    { value: 'west', label: 'West, -X' },
    { value: 'east', label: 'East, +X' },
  ],
};

export const PART_FIELDS = {
  block: [...CORNERS, YAW, SURFACE],
  wedge: [
    ...CORNERS, RISE,
    { type: 'number', path: 'low', label: 'Low side', unit: 'units', fallback: '0', note: 'Height at the other side. Less than the full height.' },
    YAW, SURFACE,
  ],
  hull: [YAW, SURFACE],
  column: [
    PLACE,
    { type: 'number', path: 'radius', label: 'Radius', unit: 'units', note: 'From the middle out to a corner.' },
    { type: 'number', path: 'height', label: 'Height', unit: 'units' },
    { type: 'number', path: 'sides', label: 'Sides', unit: '3 to 32', step: 1 },
    YAW, SURFACE,
  ],
  stairs: [...CORNERS, RISE, { type: 'number', path: 'steps', label: 'Steps', unit: '2 to 64', step: 1 }, YAW, SURFACE],
  window: [
    ...CORNERS,
    { type: 'numbers', path: 'hole.min', label: 'Hole from', names: ['Across', 'Up'], note: 'From the bottom, and from the end with the lowest X or Z.' },
    { type: 'numbers', path: 'hole.max', label: 'Hole to', names: ['Across', 'Up'], note: 'It may reach an edge, for a doorway.' },
    YAW, SURFACE,
  ],
  ramp: [
    { ...PLACE, label: 'Ridge starts', note: 'Where the top edge begins.' },
    { ...YAW, label: 'Runs', note: 'The way it runs. 0 is north, to -Z. More turns left.' },
    {
      type: 'choice', path: 'face', label: 'Ridden on', note: 'The side of the top edge that players surf on, seen along the way.',
      options: [{ value: 'left', label: 'Left side' }, { value: 'right', label: 'Right side' }],
    },
    { type: 'number', path: 'length', label: 'Length', unit: 'units', note: 'Along the top edge.' },
    { type: 'number', path: 'fall', label: 'Fall', unit: 'down for each 1 ahead', step: 0.05, note: 'Below 0 it climbs.' },
    { type: 'number', path: 'fallAtEnd', label: 'Fall at the end', unit: 'down for each 1 ahead', step: 0.05, fallback: 'same', note: 'For a ramp that sags or arches.' },
    { type: 'number', path: 'turn', label: 'Bend', unit: DEGREES, step: 5, fallback: '0', note: 'To the left over its length. Below 0 it bends right.' },
    { type: 'number', path: 'width', label: 'Width', unit: 'units', note: 'How far the face reaches out, level.' },
    { type: 'number', path: 'steepness', label: 'Steepness', unit: 'down for each 1 out', step: 0.05, note: 'Up to 1.02 a player can stand on it.' },
    { type: 'number', path: 'back', label: 'Back', unit: 'units', fallback: '40', note: 'How far the solid reaches behind the top edge.' },
    SURFACE,
  ],
  ladder: [...CORNERS, YAW],
  water: [...CORNERS, YAW],
  platform: [
    ...CORNERS,
    { type: 'numbers', path: 'travel', label: 'Goes by', names: XYZ, note: 'From where it is to the other end of its way.' },
    { type: 'number', path: 'seconds', label: 'Takes', unit: 'seconds one way', step: 0.5, note: 'Less is faster. It goes 3500 units a second at most.' },
    { type: 'number', path: 'wait', label: 'Waits', unit: 'seconds at each end', step: 0.5, fallback: '0' },
    { type: 'number', path: 'offset', label: 'Is ahead by', unit: 'seconds', step: 0.5, fallback: '0', note: 'So that several platforms do not all move together.' },
    YAW, SURFACE,
  ],
  booster: [
    ...CORNERS,
    { ...YAW, label: 'Pushes to', note: '0 is north, to -Z. More turns left. The box turns along.' },
    { type: 'number', path: 'pitch', label: 'Pushes up', unit: DEGREES, step: 15, fallback: '0', note: '90 is straight up. Below 0 pushes down.' },
    { type: 'number', path: 'speed', label: 'Speed', unit: 'units a second', step: 50, note: 'Whoever touches it is at least this fast that way. Running is 250.' },
  ],
} as const satisfies Record<PartType, readonly Field[]>;

const BACK_TO: readonly Field[] = [
  { type: 'numbers', path: 'spawn.at', label: 'Falls go to', names: XYZ, note: 'Feet of a player who fell in this stage.' },
  { type: 'number', path: 'spawn.yaw', label: 'Looks', unit: DEGREES, step: 15, note: '0 looks north, to -Z. More turns left.' },
  { type: 'number', path: 'spawn.pitch', label: 'Looks up', unit: DEGREES, step: 5, fallback: '0', note: 'Below 0 looks down.' },
];

export const ZONE_FIELDS = {
  start: CORNERS,
  stage: [
    ...CORNERS, ...BACK_TO,
    { type: 'number', path: 'fallsBelow', label: 'Fallen below', unit: 'height', fallback: 'as the map', note: 'Feet under this height go back to the spot above.' },
    { type: 'flag', path: 'isWarp', label: 'Also moves players there', fallback: false, note: 'Going into the stage puts a player on that spot.' },
  ],
  finish: CORNERS,
  reset: CORNERS,
} as const satisfies Record<MapZone['type'], readonly Field[]>;

export const SIGN_FIELDS: readonly Field[] = [
  { type: 'text', path: 'text', label: 'Text', isLong: true },
  PLACE,
  {
    type: 'choice', path: 'on', label: 'Lies on',
    options: [{ value: 'floor', label: 'Floor' }, { value: 'wall', label: 'Wall' }],
  },
  { ...YAW, label: 'Read looking', note: 'The way a reader looks. 0 is north, to -Z.' },
  { type: 'number', path: 'size', label: 'Letter height', unit: 'units', step: 4, fallback: '24' },
  {
    type: 'choice', path: 'align', label: 'Align', fallback: 'center',
    options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }],
  },
  {
    type: 'choice', path: 'tone', label: 'Colour', fallback: 'ink',
    options: [{ value: 'ink', label: 'Dark, for pale walls' }, { value: 'paper', label: 'Pale, for dark walls' }],
  },
];

export const SPAWN_FIELDS: readonly Field[] = [
  { ...PLACE, note: 'Where the feet stand.' },
  { type: 'number', path: 'yaw', label: 'Looks', unit: DEGREES, step: 15, note: '0 looks north, to -Z. More turns left.' },
  { type: 'number', path: 'pitch', label: 'Looks up', unit: DEGREES, step: 5, fallback: '0', note: 'Below 0 looks down.' },
];

/** At the top of everything that has an id. */
export const NAMING_FIELDS: readonly Field[] = [NAME, ID];
export const CORNER_NAMES = XYZ;
