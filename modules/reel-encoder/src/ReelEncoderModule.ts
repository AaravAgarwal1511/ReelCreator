import { NativeModule, requireNativeModule } from 'expo';

import { EncoderFrame, EncoderOptions, ReelEncoderModuleEvents } from './ReelEncoder.types';

declare class ReelEncoderModule extends NativeModule<ReelEncoderModuleEvents> {
  /** Encode the ordered frames into a single MP4 at options.outputPath; resolves to that path. */
  renderReel(frames: EncoderFrame[], options: EncoderOptions): Promise<string>;
}

export default requireNativeModule<ReelEncoderModule>('ReelEncoder');
