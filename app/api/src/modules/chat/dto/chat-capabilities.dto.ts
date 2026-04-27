export interface ChatCapabilitiesDto {
  tools: Array<{
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>;
  skills: Array<{
    name: string;
    display_name: string;
    references: string[];
  }>;
}
