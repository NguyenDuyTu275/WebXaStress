export interface MethodModifier {
  /** id của phương thức phá hủy bị ảnh hưởng */
  methodId: string;
  /** Câu bình luận hài hước hiện ra khi dùng phương thức này */
  quip: string;
}

export interface University {
  id: string;
  name: string;
  shortName: string;
  /** Khu vực (theo tên quận/huyện cũ quen thuộc) */
  district: string;
  category: string;
  /** Màu chủ đạo dùng để vẽ khuôn viên */
  color: string;
  /** Độ "lì đòn" 1-10, càng cao càng khó phá */
  durability: number;
  /** Câu đùa giới thiệu trường */
  motto: string;
  /** Phương thức mà trường này chống chịu tốt (sát thương x0.5) */
  resist?: MethodModifier;
  /** Phương thức mà trường này đặc biệt "yếu" (sát thương x1.75) */
  weak?: MethodModifier;
}
