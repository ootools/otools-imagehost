/** 拖放/粘贴共用的图片判定：部分 WebView 不给文件填 MIME，按扩展名兜底。 */
const IMAGE_EXTENSION = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|svgz?|tiff?)$/i;

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSION.test(file.name);
}

/** dragover 阶段 dataTransfer.files 常为空，必须同时看 types / items。 */
export function isFileDrag(event: DragEvent): boolean {
  const transfer = event.dataTransfer;
  if (!transfer) return false;
  const types = Array.from(transfer.types ?? []).map((type) => String(type).toLowerCase());
  if (types.includes('files')) return true;
  if (transfer.files && transfer.files.length) return true;
  return Array.from(transfer.items ?? []).some((item) => item.kind === 'file');
}

/** 返回拖入的原始文件；是否算图片由 onFiles 统一判定并给出用户反馈。 */
export function filesFromDrag(event: DragEvent): File[] {
  const transfer = event.dataTransfer;
  if (!transfer) return [];
  const direct = Array.from(transfer.files ?? []);
  if (direct.length) return direct;
  return Array.from(transfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
}
