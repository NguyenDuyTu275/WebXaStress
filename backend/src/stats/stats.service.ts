import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MethodsService } from '../methods/methods.service';
import { UniversitiesService } from '../universities/universities.service';
import { CreateDestructionDto } from './dto/create-destruction.dto';

interface UniversityStat {
  attacks: number;
  razed: number;
  /** Tổng % thiệt hại cộng dồn */
  damage: number;
  lastAt: string | null;
}

interface RecentEvent {
  universityId: string;
  methodId: string;
  damage: number;
  razed: boolean;
  at: string;
}

interface StatsState {
  totalAttacks: number;
  totalRazed: number;
  universities: Record<string, UniversityStat>;
  methods: Record<string, number>;
  recent: RecentEvent[];
}

const RECENT_LIMIT = 20;
const SAVE_DELAY_MS = 2000;

@Injectable()
export class StatsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(StatsService.name);
  // Mặc định: backend/data/stats.json (không phụ thuộc thư mục đang đứng khi chạy lệnh)
  private readonly file = process.env.DATA_FILE ?? join(__dirname, '..', '..', 'data', 'stats.json');
  private state: StatsState = StatsService.emptyState();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly universities: UniversitiesService,
    private readonly methods: MethodsService,
  ) {}

  private static emptyState(): StatsState {
    return { totalAttacks: 0, totalRazed: 0, universities: {}, methods: {}, recent: [] };
  }

  onModuleInit() {
    try {
      if (existsSync(this.file)) {
        const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<StatsState>;
        this.state = { ...StatsService.emptyState(), ...parsed };
        this.logger.log(`Đã nạp thống kê: ${this.state.totalAttacks} lượt phá hủy`);
      }
    } catch (err) {
      this.logger.warn(`Không đọc được ${this.file}, bắt đầu thống kê mới: ${String(err)}`);
      this.state = StatsService.emptyState();
    }
  }

  onApplicationShutdown() {
    this.flush();
  }

  record(dto: CreateDestructionDto) {
    if (!this.universities.exists(dto.universityId)) {
      throw new BadRequestException('Trường này không tồn tại (hoặc đã bị xóa sổ thật rồi)');
    }
    if (!this.methods.exists(dto.methodId)) {
      throw new BadRequestException('Phương thức phá hủy không hợp lệ');
    }

    const now = new Date().toISOString();
    const damage = Math.round(dto.damage * 10) / 10;
    const razed = dto.razed === true;

    const uni = (this.state.universities[dto.universityId] ??= {
      attacks: 0,
      razed: 0,
      damage: 0,
      lastAt: null,
    });
    uni.attacks += 1;
    uni.damage = Math.round((uni.damage + damage) * 10) / 10;
    uni.lastAt = now;
    if (razed) uni.razed += 1;

    this.state.methods[dto.methodId] = (this.state.methods[dto.methodId] ?? 0) + 1;
    this.state.totalAttacks += 1;
    if (razed) this.state.totalRazed += 1;

    this.state.recent.unshift({ universityId: dto.universityId, methodId: dto.methodId, damage, razed, at: now });
    this.state.recent.length = Math.min(this.state.recent.length, RECENT_LIMIT);

    this.scheduleSave();
    return { universityId: dto.universityId, attacks: uni.attacks, razed: uni.razed, totalAttacks: this.state.totalAttacks };
  }

  summary() {
    const uniEntries = Object.entries(this.state.universities).filter(([id]) => this.universities.exists(id));

    const topUniversities = uniEntries
      .sort(([, a], [, b]) => b.attacks - a.attacks || b.razed - a.razed)
      .slice(0, 10)
      .map(([id, s]) => {
        const u = this.universities.findOne(id);
        return { universityId: id, name: u.name, shortName: u.shortName, color: u.color, ...s };
      });

    const topMethods = Object.entries(this.state.methods)
      .filter(([id]) => this.methods.exists(id))
      .sort(([, a], [, b]) => b - a)
      .map(([id, uses]) => {
        const m = this.methods.findOne(id);
        return { methodId: id, name: m.name, icon: m.icon, uses };
      });

    const recent = this.state.recent
      .filter((e) => this.universities.exists(e.universityId) && this.methods.exists(e.methodId))
      .map((e) => {
        const u = this.universities.findOne(e.universityId);
        const m = this.methods.findOne(e.methodId);
        return { ...e, shortName: u.shortName, universityName: u.name, methodName: m.name, methodIcon: m.icon };
      });

    const perUniversity: Record<string, { attacks: number; razed: number }> = {};
    for (const [id, s] of uniEntries) perUniversity[id] = { attacks: s.attacks, razed: s.razed };

    return {
      totalAttacks: this.state.totalAttacks,
      totalRazed: this.state.totalRazed,
      topUniversities,
      topMethods,
      recent,
      perUniversity,
    };
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, SAVE_DELAY_MS);
    this.saveTimer.unref();
  }

  private flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      renameSync(tmp, this.file);
    } catch (err) {
      this.logger.error(`Không lưu được thống kê: ${String(err)}`);
    }
  }
}
