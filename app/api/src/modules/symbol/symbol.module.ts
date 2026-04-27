import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SettingModule } from '../setting/setting.module';
import { SymbolController } from './symbol.controller';
import { SymbolEntity } from './symbol.entity';
import { SymbolService } from './symbol.service';

@Module({
  imports: [TypeOrmModule.forFeature([SymbolEntity]), SettingModule],
  controllers: [SymbolController],
  providers: [SymbolService],
  exports: [SymbolService],
})
export class SymbolModule {}
