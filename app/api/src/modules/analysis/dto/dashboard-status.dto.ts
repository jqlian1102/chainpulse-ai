export interface DashboardStatusItemDto {
  status: string;
  detail: string;
  checked_at: string;
}

export interface DashboardStatusDto {
  data_source: DashboardStatusItemDto;
  analysis: DashboardStatusItemDto;
  llm: DashboardStatusItemDto;
  alert: DashboardStatusItemDto;
}
