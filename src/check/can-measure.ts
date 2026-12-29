import type { MapFile } from '../lib/map-file/map-file.types';

/**
 * Whether the bot can say how hard a map is. It plays the same moves again and again with small mistakes.
 * A person who is late waits for the next platform, and those moves can not.
 */
export const canMeasure = ({ parts }: Pick<MapFile, 'parts'>): boolean => parts.every(({ type }) => type !== 'platform');
