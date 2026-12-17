/** Bỏ dấu tiếng Việt để tìm kiếm: "Bách khoa" -> "bach khoa" */
export function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

const numberFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

export function formatNumber(n: number): string {
  return numberFmt.format(n)
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 10) return 'vừa xong'
  if (diff < 60) return `${Math.floor(diff)} giây trước`
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  return `${Math.floor(diff / 86400)} ngày trước`
}

/** Chọn chữ sáng/tối dễ đọc trên nền màu */
export function readableText(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? '#1a1a1a' : '#ffffff'
}
