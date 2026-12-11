import "server-only";
import sharp from "sharp";

/** The side of the stored picture in pixels. The largest thumbnail is 128 pixels wide, so this is sharp on a dense screen. */
export const PICTURE_SIDE = 320;

/**
 * Turns an uploaded photo into what is stored (spec/14): a square WebP of the middle of the photo, turned upright.
 * Re-encoding also drops everything else the file carried, such as the place a phone photo was taken. Returns null
 * when the file cannot be read as a picture, which also catches a file that only starts like one.
 */
export async function toStoredPicture(bytes: Uint8Array): Promise<Buffer | null> {
  try {
    return await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize(PICTURE_SIDE, PICTURE_SIDE, { fit: "cover", position: "centre" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
}
