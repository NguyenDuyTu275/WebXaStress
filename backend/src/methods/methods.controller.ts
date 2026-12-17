import { Controller, Get, Param } from '@nestjs/common';
import { MethodsService } from './methods.service';

@Controller('methods')
export class MethodsController {
  constructor(private readonly methods: MethodsService) {}

  @Get()
  findAll() {
    return this.methods.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.methods.findOne(id);
  }
}
