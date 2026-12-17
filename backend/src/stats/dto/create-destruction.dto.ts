import { IsBoolean, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateDestructionDto {
  @IsString()
  @Length(1, 40)
  universityId: string;

  @IsString()
  @Length(1, 40)
  methodId: string;

  /** Phần trăm khuôn viên bị phá hủy bởi đòn tấn công này (0-100) */
  @IsNumber()
  @Min(0)
  @Max(100)
  damage: number;

  /** true nếu đòn này khiến trường bị san phẳng hoàn toàn */
  @IsOptional()
  @IsBoolean()
  razed?: boolean;
}
