import { Injectable, NotFoundException } from '@nestjs/common';
import { UNIVERSITIES } from './universities.data';
import { University } from './university.model';

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu */
export function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

@Injectable()
export class UniversitiesService {
  private readonly byId = new Map(UNIVERSITIES.map((u) => [u.id, u]));

  findAll(query?: string, category?: string): University[] {
    let list = UNIVERSITIES;
    if (category) {
      list = list.filter((u) => u.category === category);
    }
    if (query && query.trim()) {
      const q = normalizeVi(query);
      list = list.filter((u) =>
        [u.name, u.shortName, u.district, u.category].some((field) => normalizeVi(field).includes(q)),
      );
    }
    return list;
  }

  findOne(id: string): University {
    const university = this.byId.get(id);
    if (!university) {
      throw new NotFoundException(`Không tìm thấy trường "${id}" – có khi đã bị phá từ trước rồi?`);
    }
    return university;
  }

  exists(id: string): boolean {
    return this.byId.has(id);
  }

  categories(): string[] {
    return [...new Set(UNIVERSITIES.map((u) => u.category))].sort((a, b) => a.localeCompare(b, 'vi'));
  }
}
