// anteprima web: sceglie un'immagine dal computer con un campo file
export async function requestMediaLibraryPermissionsAsync() {
  return { granted: true };
}
export async function launchImageLibraryAsync() {
  return new Promise<{ canceled: boolean; assets: { uri: string; width: number; height: number }[] | null }>((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return resolve({ canceled: true, assets: null });
      const uri = URL.createObjectURL(f);
      const im = new Image();
      im.onload = () => resolve({ canceled: false, assets: [{ uri, width: im.naturalWidth, height: im.naturalHeight }] });
      im.src = uri;
    };
    inp.click();
  });
}
