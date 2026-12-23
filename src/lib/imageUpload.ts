import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function resizeImageToJpegBytes(
  uri: string,
  width: number,
  compress: number,
): Promise<ArrayBuffer> {
  const rendered = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const saved = await rendered.saveAsync({ compress, format: SaveFormat.JPEG });
  return new File(saved.uri).arrayBuffer();
}
