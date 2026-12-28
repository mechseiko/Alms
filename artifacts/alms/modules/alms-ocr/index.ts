import { requireNativeModule } from 'expo';

export interface AlmsOcrNativeModule {
  recognize(uri: string): Promise<string>;
  getInstallSource(): Promise<string>;
}

export default requireNativeModule<AlmsOcrNativeModule>('AlmsOcr');
