import { Controller, Get, Param, Query } from '@nestjs/common';
import { UniversitiesService } from './universities.service';

@Controller('universities')
export class UniversitiesController {
  constructor(private readonly universities: UniversitiesService) {}

  @Get()
  findAll(@Query('q') q?: string, @Query('category') category?: string) {
    return this.universities.findAll(q, category);
  }

  @Get('categories')
  categories() {
    return this.universities.categories();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.universities.findOne(id);
  }
}
