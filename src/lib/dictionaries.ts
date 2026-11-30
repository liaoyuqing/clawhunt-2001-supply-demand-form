import type { DictKey, Option } from "../types";

export const INDUSTRIES: Option[] = [
  { value: "manufacturing", label: "制造业" },
  { value: "logistics", label: "物流仓储" },
  { value: "it_services", label: "信息技术服务" },
  { value: "retail_trade", label: "商贸零售" },
  { value: "green_energy", label: "节能环保" },
  { value: "culture_media", label: "文化创意" },
];

export const CATEGORIES: Option[] = [
  { value: "space", label: "场地资源" },
  { value: "equipment", label: "设备共享" },
  { value: "capacity", label: "物流运力" },
  { value: "capital", label: "资金与投资" },
  { value: "tech_service", label: "技术与服务" },
  { value: "channel", label: "渠道与客源" },
];

/** 预算只以分档存在，AI 不计算金额，也不接受自由输入 */
export const BUDGET_TIERS: Option[] = [
  { value: "tier_under_5w", label: "5 万元以下" },
  { value: "tier_5w_20w", label: "5 万 - 20 万元" },
  { value: "tier_20w_50w", label: "20 万 - 50 万元" },
  { value: "tier_above_50w", label: "50 万元以上" },
  { value: "tier_negotiable", label: "面议" },
];

export const EXPIRY_WINDOWS: Option[] = [
  { value: "within_1m", label: "1 个月内" },
  { value: "1m_3m", label: "1 - 3 个月" },
  { value: "3m_6m", label: "3 - 6 个月" },
  { value: "over_6m", label: "6 个月以上" },
];

export const VISIBILITIES: Option[] = [
  { value: "staff_only", label: "仅员工撮合（默认）" },
  { value: "member_masked", label: "会员企业可见（企业名脱敏）" },
  { value: "match_pool", label: "进入撮合池（仅摘要可见）" },
];

export const SD_TYPES: Option[] = [
  { value: "demand", label: "需求" },
  { value: "supply", label: "供给" },
];

export const DICT_OPTIONS: Record<DictKey, Option[]> = {
  publisher: [],
  type: SD_TYPES,
  industry: INDUSTRIES,
  category: CATEGORIES,
  budget_tier: BUDGET_TIERS,
  visibility: VISIBILITIES,
  expected_window: EXPIRY_WINDOWS,
};

export const DICT_LABELS: Record<DictKey, string> = {
  publisher: "发布企业",
  type: "类型",
  industry: "所属行业",
  category: "供需类别",
  budget_tier: "预算档位",
  visibility: "可见范围",
  expected_window: "期望对接时间",
};

export const TEXT_LABELS: Record<"summary" | "detail", string> = {
  summary: "一句话描述",
  detail: "补充说明",
};

export const REQUIRED_KEYS: DictKey[] = [
  "publisher",
  "type",
  "industry",
  "category",
  "budget_tier",
  "visibility",
];

export function labelOf(options: Option[], value: string | null): string {
  if (!value) return "";
  const hit = options.find((o) => o.value === value);
  return hit ? hit.label : "";
}

export function isKnownOption(options: Option[], value: string | null): boolean {
  if (!value) return false;
  return options.some((o) => o.value === value);
}
