const imageLoads = new Map<string, Promise<HTMLImageElement>>();

/** Load each activity image once and share the result across level changes. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = imageLoads.get(src);
  if (existing) {
    return existing;
  }

  const imageLoad = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image), {once: true});
    image.addEventListener(
      'error',
      () => reject(new Error(`Failed to load image at ${src}`)),
      {once: true},
    );
    image.src = src;
  }).catch(error => {
    imageLoads.delete(src);
    throw error;
  });

  imageLoads.set(src, imageLoad);
  return imageLoad;
}
