export type SdType = "demand" | "supply";

export type ConfidenceLevel = "high" | "medium" | "low";

/** 字典字段：只能从下拉选项中选择，不接受自由文本 */
export type DictKey =
  | "publisher"
  | "type"
  | "industry"
  | "category"
  | "budget_tier"
  | "visibility"
  | "expected_window";

/** 自由文本字段：只有一句话描述与补充说明两个 */
export type TextKey = "summary" | "detail";

export type FieldKey = DictKey | TextKey;

export interface Option {
  value: string;
  label: string;
}

export interface Company {
  id: string;
  name: string;
  industry: string;
  city: string;
}

export interface FormValue {
  publisher: string | null;
  type: SdType | null;
  industry: string | null;
  category: string | null;
  budget_tier: string | null;
  visibility: string | null;
  expected_window: string | null;
  summary: string;
  detail: string;
}

export interface Evidence {
  /** 原文依据片段（完整句子） */
  snippet: string;
  /** 片段在原文中的起止下标，用于高亮 */
  start: number;
  end: number;
}

export interface ExtractField {
  key: FieldKey;
  value: string;
  /** 0 - 1 */
  confidence: number;
  evidence: Evidence;
}

export interface ExtractResult {
  fields: ExtractField[];
  model: string;
  request_id: string;
}

export const EMPTY_FORM: FormValue = {
  publisher: null,
  type: null,
  industry: null,
  category: null,
  budget_tier: null,
  visibility: null,
  expected_window: null,
  summary: "",
  detail: "",
};

export const SUMMARY_MAX = 200;
