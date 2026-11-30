import {
  DICT_LABELS,
  DICT_OPTIONS,
  REQUIRED_KEYS,
} from "./dictionaries";
import type {
  Company,
  DictKey,
  ExtractResult,
  FieldKey,
  FormValue,
  TextKey,
} from "../types";
import { EMPTY_FORM, SUMMARY_MAX } from "../types";

export const TEXT_KEYS: TextKey[] = ["summary", "detail"];

export function emptyForm(): FormValue {
  return { ...EMPTY_FORM };
}

export function isDictKey(key: string): key is DictKey {
  return Object.prototype.hasOwnProperty.call(DICT_OPTIONS, key);
}

/** 发布企业来自企业名录（接口拉取），其余字典字段来自静态字典 */
export function dictValueAccepted(
  key: DictKey,
  value: string | null,
  companies: Company[] = [],
): boolean {
  if (!value) return false;
  if (key === "publisher") return companies.some((company) => company.id === value);
  return DICT_OPTIONS[key].some((option) => option.value === value);
}

export interface CompletenessResult {
  ok: boolean;
  missing: FieldKey[];
  missingLabels: string[];
  unconfirmedLow: FieldKey[];
}

/**
 * 必填校验。三类条件：必填字典字段已选且在选项白名单内、一句话描述非空且不超长、
 * AI 预填的低置信度字段已被员工逐项确认（confirmedKeys 里登记过）。
 */
export function checkCompleteness(
  form: FormValue,
  lowConfidenceKeys: FieldKey[] = [],
  confirmedKeys: FieldKey[] = [],
  companies: Company[] = [],
): CompletenessResult {
  const missing: FieldKey[] = [];
  for (const key of REQUIRED_KEYS) {
    if (!dictValueAccepted(key, form[key], companies)) missing.push(key);
  }
  const summary = form.summary.trim();
  if (!summary) missing.push("summary");
  else if (summary.length > SUMMARY_MAX) missing.push("summary");
  const unconfirmedLow = lowConfidenceKeys.filter((key) => confirmedKeys.indexOf(key) < 0);
  return {
    ok: missing.length === 0 && unconfirmedLow.length === 0,
    missing,
    missingLabels: missing.map((key) =>
      isDictKey(key) ? DICT_LABELS[key] : key === "summary" ? "一句话描述" : "补充说明",
    ),
    unconfirmedLow,
  };
}

export interface ApplyOutcome {
  next: FormValue;
  applied: FieldKey[];
  /** 抽取结果里不在字典白名单的取值，按「不接受、保持原值」处理 */
  rejected: FieldKey[];
  truncatedSummary: boolean;
}

/**
 * 把抽取结果并入表单。字典字段只接受白名单内的取值——抽取接口给出字典外的
 * 自由文本（例如把「预算」抽成具体金额字符串）时直接丢弃，不会写进表单，
 * 这样 AI 也无法绕过「字典字段只能下拉选择」的约束。
 */
export function applyExtraction(form: FormValue, result: ExtractResult): ApplyOutcome {
  const next: FormValue = { ...form };
  const applied: FieldKey[] = [];
  const rejected: FieldKey[] = [];
  let truncatedSummary = false;

  for (const field of result.fields) {
    if (isDictKey(field.key)) {
      if (!dictValueAccepted(field.key, field.value)) {
        rejected.push(field.key);
        continue;
      }
      (next as unknown as Record<string, unknown>)[field.key] = field.value;
      applied.push(field.key);
      continue;
    }
    const text = String(field.value ?? "");
    if (field.key === "summary") {
      const clamped = text.length > SUMMARY_MAX ? text.slice(0, SUMMARY_MAX) : text;
      truncatedSummary = clamped.length !== text.length;
      next.summary = clamped;
    } else {
      next.detail = text;
    }
    applied.push(field.key);
  }
  return { next, applied, rejected, truncatedSummary };
}

/** 置信度低于阈值的字段集合，用于标黄与「逐项确认」 */
export function lowConfidenceKeysOf(result: ExtractResult, threshold: number): FieldKey[] {
  return result.fields.filter((field) => field.confidence < threshold).map((field) => field.key);
}

/** 同一段原文里标出依据片段，供悬停高亮 */
export function splitEvidence(raw: string, snippet: string, start: number): { before: string; hit: string; after: string } {
  const index = raw.indexOf(snippet, Math.max(0, start - 4));
  const at = index >= 0 ? index : start;
  const safeAt = at < 0 ? 0 : at;
  return {
    before: raw.slice(0, safeAt),
    hit: raw.slice(safeAt, safeAt + snippet.length),
    after: raw.slice(safeAt + snippet.length),
  };
}

export function toPayload(form: FormValue): Record<string, unknown> {
  return {
    publisher_company_id: form.publisher,
    sd_type: form.type,
    industry: form.industry,
    category: form.category,
    budget_tier: form.budget_tier,
    visibility: form.visibility,
    expected_window: form.expected_window,
    summary: form.summary.trim(),
    detail: form.detail.trim(),
  };
}
