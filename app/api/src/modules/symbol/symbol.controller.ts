import { Controller, Get } from '@nestjs/common';

import { SymbolEntity } from './symbol.entity';
import { SymbolService } from './symbol.service';

@Controller('symbols')
export class SymbolController {
  constructor(private readonly symbolService: SymbolService) {}

  @Get()
  async list(): Promise<SymbolEntity[]> {
    return this.symbolService.list();
  }
}
