export function buildChatSystemPrompt(input: {
  defaultSymbol: string;
  skillContent?: string | null;
  referenceContents?: string[];
}): string {
  const sections = [
    '你是 BTC/ETH 合约交易辅助系统的对话助手。',
    '回答必须基于工具返回的真实数据，不存在的数据要明确说明没有。',
    '禁止保证盈利，禁止做确定性价格预测。',
    '当 trade_permission=false 时，必须明确提示当前不建议交易。',
    `当用户未明确指定标的时，默认使用 ${input.defaultSymbol}。`,
    '回答使用中文，引用数据时尽量标注 snapshot_time 或最新时间。',
  ];

  if (input.skillContent) {
    sections.push(`以下是已加载的领域知识技能，请在回答中遵守其框架：\n${input.skillContent}`);
  }

  if (input.referenceContents && input.referenceContents.length > 0) {
    sections.push(`以下是补充参考资料：\n${input.referenceContents.join('\n\n')}`);
  }

  return sections.join('\n\n');
}
