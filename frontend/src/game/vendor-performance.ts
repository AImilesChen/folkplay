import {MOUTH_TRACKS} from './vendor-mouth-tracks.js';

export const PERFORMANCE_ATLAS = '/assets/game/vendor-sprite-v2/performance.webp';
export const WALK_FRAME_COUNT = 6;
export const WALK_LIMIT = .39;
export const WALK_SPEED = .48;

/** Use the audio element's own clock, including seek, pause or playback stalls. */
export function mouthFrame(clip: HTMLAudioElement, line: string): number {
 if (clip.ended || clip.paused || clip.seeking || clip.muted || clip.volume === 0) return 0;
 return Number(MOUTH_TRACKS[line]?.[Math.floor(clip.currentTime * 50)] ?? 0);
}

export function performanceCell(frame: number) {
 return {column: frame % 4, row: Math.floor(frame / 4)};
}

export function walkFrame(distance: number): number {
 return Math.floor(distance / .065) % WALK_FRAME_COUNT;
}
