export interface DestructionMethod {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** Mức độ tàn phá hiển thị trên giao diện (1-5) */
  power: number;
  /** Thời gian ước tính của hiệu ứng (giây) */
  duration: number;
  /** Tin tức hài hước hiện trên bản tin, {building} và {school} sẽ được thay thế */
  news: string[];
}
