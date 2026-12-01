const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif)$/i

/** Detects images by the URL path extension, ignoring Firebase's `?alt=media&token=…`. */
export function isImageUrl(url: string): boolean {
  try {
    return IMAGE_EXTENSION.test(new URL(url).pathname)
  } catch {
    return IMAGE_EXTENSION.test(url.split(/[?#]/)[0])
  }
}
