import { registerWebModule, NativeModule } from 'expo';

import { EncoderFrame, EncoderOptions, ReelEncoderModuleEvents } from './ReelEncoder.types';

// ReelEncoder is a native-only module (MediaCodec). Web is not supported.
class ReelEncoderModule extends NativeModule<ReelEncoderModuleEvents> {
  async renderReel(_frames: EncoderFrame[], _options: EncoderOptions): Promise<string> {
    throw new Error('ReelEncoder is not available on web.');
  }
}

export default registerWebModule(ReelEncoderModule, 'ReelEncoderModule');
