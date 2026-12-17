import { Injectable, NotFoundException } from '@nestjs/common';
import { DestructionMethod } from './method.model';
import { METHODS } from './methods.data';

@Injectable()
export class MethodsService {
  private readonly byId = new Map(METHODS.map((m) => [m.id, m]));

  findAll(): DestructionMethod[] {
    return METHODS;
  }

  findOne(id: string): DestructionMethod {
    const method = this.byId.get(id);
    if (!method) {
      throw new NotFoundException(`Không có phương thức phá hủy "${id}"`);
    }
    return method;
  }

  exists(id: string): boolean {
    return this.byId.has(id);
  }
}
