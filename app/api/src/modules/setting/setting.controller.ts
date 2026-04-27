import { Body, Controller, Get, Patch } from '@nestjs/common';

import { SystemSettingsDto } from './dto/system-settings.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingService } from './setting.service';

@Controller('settings')
export class SettingController {
  constructor(private readonly settingService: SettingService) {}

  @Get()
  async getSettings(): Promise<SystemSettingsDto> {
    return this.settingService.getSettings();
  }

  @Patch()
  async updateSettings(@Body() body: UpdateSettingsDto): Promise<SystemSettingsDto> {
    return this.settingService.updateSettings(body);
  }
}
