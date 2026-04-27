import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { SettingService } from '../setting/setting.service';
import { SymbolEntity } from './symbol.entity';

@Injectable()
export class SymbolService {
  constructor(
    @InjectRepository(SymbolEntity)
    private readonly symbolRepository: Repository<SymbolEntity>,
    private readonly settingService: SettingService,
  ) {}

  async list(): Promise<SymbolEntity[]> {
    const [rows, activeSymbols] = await Promise.all([
      this.symbolRepository.find({
        where: {
          is_active: true,
        },
        order: {
          symbol: 'ASC',
        },
      }),
      this.settingService.getActiveSymbols(),
    ]);

    return rows.filter((item) => activeSymbols.includes(item.symbol));
  }
}
