// expo-image-manipulator nel browser: ridimensiona e comprime con un canvas
export enum SaveFormat { JPEG = 'jpeg', PNG = 'png', WEBP = 'webp' }
export const ImageManipulator = {
  manipulate(uri: string) {
    let size: { width?: number; height?: number } | null = null;
    const ctx = {
      resize(s: { width?: number; height?: number }) {
        size = s;
        return ctx;
      },
      async renderAsync() {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        await new Promise<void>((ok, ko) => {
          im.onload = () => ok();
          im.onerror = () => ko(new Error('immagine non leggibile'));
          im.src = uri;
        });
        const W = im.naturalWidth, H = im.naturalHeight;
        let w = W, h = H;
        if (size?.width) { w = size.width; h = Math.round((H * w) / W); }
        else if (size?.height) { h = size.height; w = Math.round((W * h) / H); }
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d')!.drawImage(im, 0, 0, w, h);
        return {
          width: w,
          height: h,
          async saveAsync(o?: { compress?: number; format?: SaveFormat; base64?: boolean }) {
            const url = cv.toDataURL(o?.format === SaveFormat.PNG ? 'image/png' : 'image/jpeg', o?.compress ?? 0.8);
            return { uri: url, width: w, height: h, base64: url.slice(url.indexOf(',') + 1) };
          },
        };
      },
    };
    return ctx;
  },
};
