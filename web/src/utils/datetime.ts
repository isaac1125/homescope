/**
 * 將 UTC ISO 時間戳格式化為台北時間（Asia/Taipei, UTC+8）
 */
export function formatTaipeiDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '未提供';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const formatted = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  return `${formatted} (UTC+8)`;
}
