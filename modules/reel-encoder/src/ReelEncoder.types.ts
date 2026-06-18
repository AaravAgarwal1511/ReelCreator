export type PhotoFrame = { type: 'photo'; uri: string; durationMs: number };
export type VideoFrame = { type: 'video'; uri: string };
/** One segment of the reel, in render order. */
export type EncoderFrame = PhotoFrame | VideoFrame;

export type EncoderOptions = {
  width: number;
  height: number;
  fps: number;
  bitrateBps: number;
  /** Mux a silent AAC track (set by the Instagram-ingest test in Part A). */
  withSilentAudio: boolean;
  /** Absolute filesystem path (NO file:// scheme) to write the .mp4 to. */
  outputPath: string;
};

export type RenderProgressEvent = { progress: number };

export type ReelEncoderModuleEvents = {
  onProgress: (event: RenderProgressEvent) => void;
};
