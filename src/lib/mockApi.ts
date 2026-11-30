import type {
  Company,
  ConfidenceLevel,
  ExtractField,
  ExtractResult,
} from "../types";

/** 工单依赖 S2-WB / S5-MATCH 的接口一律先用桩，对接契约见 README 第三节 */

export const LOW_CONFIDENCE_THRESHOLD = 0.6;
export const HIGH_CONFIDENCE_THRESHOLD = 0.85;

export function classifyConfidence(score: number): ConfidenceLevel {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) return "high";
  if (score >= LOW_CONFIDENCE_THRESHOLD) return "medium";
  return "low";
}

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: "高",
  medium: "中",
  low: "低",
};

/** 虚构会员企业名录，仅用于演示 CRM 企业选择器 */
export const COMPANIES: Company[] = [
  { id: "c_1001", name: "青屿精工制造有限公司", industry: "manufacturing", city: "苏州" },
  { id: "c_1002", name: "云梯仓储物流有限公司", industry: "logistics", city: "嘉兴" },
  { id: "c_1003", name: "衡星信息技术有限公司", industry: "it_services", city: "杭州" },
  { id: "c_1004", name: "澜川商贸有限公司", industry: "retail_trade", city: "宁波" },
  { id: "c_1005", name: "金穗节能环保科技有限公司", industry: "green_energy", city: "无锡" },
  { id: "c_1006", name: "南梧文化传播有限公司", industry: "culture_media", city: "上海" },
];

export type Scene = "before" | "after" | "low";

const RAW_DEMAND =
  "青屿精工下季度要把两条产线的闲置加工能力对外共享，希望园区内的会员企业优先。可用时间大约从三月起算，能持续半年左右，加工精度在 0.02 毫米以内。预算这块没谈，先按二十万到五十万之间挂档。";

const RAW_LOW =
  "有客户问能不能帮忙对接叉车资源，具体哪家企业在问还没确认，时间上说不准，先挂个需求看看。";

export function rawOf(scene: Scene): string {
  return scene === "low" ? RAW_LOW : RAW_DEMAND;
}

function field(
  key: ExtractField["key"],
  value: string,
  confidence: number,
  snippet: string,
  raw: string,
): ExtractField {
  const start = raw.indexOf(snippet);
  return {
    key,
    value,
    confidence,
    evidence: { snippet, start: start < 0 ? 0 : start, end: start < 0 ? snippet.length : start + snippet.length },
  };
}

export function buildExtraction(scene: Scene): ExtractResult {
  const raw = rawOf(scene);
  const fields =
    scene === "low"
      ? [
          field("type", "demand", 0.93, "先挂个需求看看", raw),
          field("category", "equipment", 0.51, "帮忙对接叉车资源", raw),
          field("industry", "logistics", 0.44, "叉车资源", raw),
          field("summary", "寻找可对接的叉车与仓储运力资源", 0.62, "有客户问能不能帮忙对接叉车资源", raw),
          field("budget_tier", "tier_negotiable", 0.38, "时间上说不准", raw),
          field("visibility", "staff_only", 0.71, "先挂个需求看看", raw),
        ]
      : [
          field("type", "supply", 0.96, "把两条产线的闲置加工能力对外共享", raw),
          field("category", "capacity", 0.88, "闲置加工能力对外共享", raw),
          field("industry", "manufacturing", 0.91, "青屿精工", raw),
          field("expected_window", "over_6m", 0.74, "能持续半年左右", raw),
          field("budget_tier", "tier_20w_50w", 0.69, "先按二十万到五十万之间挂档", raw),
          field("visibility", "staff_only", 0.86, "希望园区内的会员企业优先", raw),
          field("summary", "两条产线闲置加工能力对外共享，精度 0.02 毫米", 0.81, "闲置加工能力对外共享", raw),
        ];
  return { fields, model: "extract-stub-v1", request_id: "req_" + scene + "_0001" };
}

export interface ApiHandle {
  counts: Record<string, number>;
  payloads: Record<string, unknown>[];
  reset(): void;
}

export const api: ApiHandle = {
  counts: {},
  payloads: [],
  reset() {
    this.counts = {};
    this.payloads = [];
  },
};

function record(name: string, payload: unknown): void {
  api.counts[name] = (api.counts[name] ?? 0) + 1;
  api.payloads.push({ name, payload });
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function fetchCompanies(): Promise<Company[]> {
  await wait(60);
  record("companies", null);
  return COMPANIES;
}

export async function runExtract(scene: Scene): Promise<ExtractResult> {
  await wait(120);
  record("extract", { scene });
  return buildExtraction(scene);
}

/** payload 由 formModel.toPayload 生成，键名是接口契约的 snake_case */
export async function saveDraft(
  payload: Record<string, unknown>,
): Promise<{ draft_id: string; status: "draft" }> {
  await wait(90);
  record("saveDraft", payload);
  return { draft_id: "sd_draft_20261201_0001", status: "draft" };
}

export async function submitForReview(
  payload: Record<string, unknown>,
): Promise<{ ticket_id: string; status: "pending_review" }> {
  await wait(110);
  record("submitReview", payload);
  return { ticket_id: "sd_rev_20261201_0001", status: "pending_review" };
}
