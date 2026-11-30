import { useMemo, useState } from "react";
import { Button, Dialog, Input, MessagePlugin, Select, Textarea } from "tdesign-react";
import type {
  Company,
  DictKey,
  ExtractResult,
  FieldKey,
  FormValue,
} from "../types";
import { SUMMARY_MAX } from "../types";
import {
  CATEGORIES,
  DICT_LABELS,
  DICT_OPTIONS,
  EXPIRY_WINDOWS,
  INDUSTRIES,
  REQUIRED_KEYS,
  SD_TYPES,
  VISIBILITIES,
  labelOf,
} from "../lib/dictionaries";
import {
  LOW_CONFIDENCE_THRESHOLD,
  api,
  classifyConfidence,
  CONFIDENCE_LABEL,
  runExtract,
  saveDraft,
  submitForReview,
} from "../lib/mockApi";
import {
  applyExtraction,
  checkCompleteness,
  emptyForm,
  lowConfidenceKeysOf,
  toPayload,
} from "../lib/formModel";
import { EvidenceHint } from "../components/EvidenceHint";

export type Scene = "before" | "after" | "low";

export interface SupplyDemandFormProps {
  companies: Company[];
  scene?: Scene;
  initial?: FormValue;
  initialExtraction?: ExtractResult | null;
  initialConfirmed?: FieldKey[];
}

interface Trace {
  applied: FieldKey[];
  rejected: FieldKey[];
  truncated: boolean;
}

const DICT_RENDER: DictKey[] = [
  "publisher",
  "type",
  "industry",
  "category",
  "budget_tier",
  "visibility",
  "expected_window",
];

export function SupplyDemandForm({
  companies,
  scene = "before",
  initial,
  initialExtraction = null,
  initialConfirmed = [],
}: SupplyDemandFormProps) {
  const [form, setForm] = useState<FormValue>(initial ?? emptyForm());
  const [extraction, setExtraction] = useState<ExtractResult | null>(initialExtraction);
  const [confirmed, setConfirmed] = useState<FieldKey[]>(initialConfirmed);
  const [trace, setTrace] = useState<Trace>({ applied: [], rejected: [], truncated: false });
  /** 初始就有抽取结果时（如截图/联调种子），按抽取字段回显「已写入」；
      员工点过 AI 预填按钮后以真实 trace 为准。 */
  const shownTrace: Trace = extraction
    ? trace.applied.length || trace.rejected.length || trace.truncated
      ? trace
      : { applied: extraction.fields.map((field) => field.key), rejected: [], truncated: false }
    : { applied: [], rejected: [], truncated: false };
  const [busy, setBusy] = useState<"extract" | "draft" | "review" | null>(null);
  const [raw, setRaw] = useState<string>(
    initialExtraction && scene === "low"
      ? "有客户问能不能帮忙对接叉车资源，具体哪家企业在问还没确认，时间上说不准，先挂个需求看看。"
      : initialExtraction
        ? "青屿精工下季度要把两条产线的闲置加工能力对外共享，希望园区内的会员企业优先。可用时间大约从三月起算，能持续半年左右，加工精度在 0.02 毫米以内。预算这块没谈，先按二十万到五十万之间挂档。"
        : "",
  );
  const [draftInfo, setDraftInfo] = useState<string | null>(null);

  const lowKeys = useMemo(
    () => (extraction ? lowConfidenceKeysOf(extraction, LOW_CONFIDENCE_THRESHOLD) : []),
    [extraction],
  );

  const completeness = useMemo(
    () => checkCompleteness(form, lowKeys, confirmed, companies),
    [form, lowKeys, confirmed, companies],
  );

  const evidenceOf = (key: FieldKey) => extraction?.fields.find((field) => field.key === key) ?? null;

  const companyOptions = companies.map((company) => ({ value: company.id, label: company.name }));
  const optionsFor = (key: DictKey) => (key === "publisher" ? companyOptions : DICT_OPTIONS[key]);

  const setDict = (key: DictKey, value: string | null) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (confirmed.indexOf(key) < 0) setConfirmed((prev) => [...prev, key]);
  };

  const confirmLow = (key: FieldKey) => {
    setConfirmed((prev) => (prev.indexOf(key) >= 0 ? prev : [...prev, key]));
  };

  const onExtract = async () => {
    setBusy("extract");
    try {
      const result = await runExtract(scene);
      setExtraction(result);
      const outcome = applyExtraction(form, result);
      setForm(outcome.next);
      setTrace({ applied: outcome.applied, rejected: outcome.rejected, truncated: outcome.truncatedSummary });
      setConfirmed([]);
      MessagePlugin.success(`AI 预填完成，写入 ${outcome.applied.length} 个字段`);
    } finally {
      setBusy(null);
    }
  };

  const onSaveDraft = async () => {
    setBusy("draft");
    try {
      const res = await saveDraft(toPayload(form));
      setDraftInfo(`草稿 ${res.draft_id} 已保存`);
      MessagePlugin.success("草稿已保存");
    } finally {
      setBusy(null);
    }
  };

  const [confirmOpen, setConfirmOpen] = useState(false);
  const onSubmit = () => {
    setConfirmOpen(true);
  };
  const doSubmit = async () => {
    setConfirmOpen(false);
    setBusy("review");
    try {
      const res = await submitForReview(toPayload(form));
      setDraftInfo(`审核单 ${res.ticket_id} 已提交，进入审核与 AI 复核队列`);
      MessagePlugin.success("已提交审核");
    } finally {
      setBusy(null);
    }
  };

  /** 低置信度字段没逐项确认前不给提交，即使其余必填项都齐 */
  const pendingLow = lowKeys.filter((key) => confirmed.indexOf(key) < 0);
  const submitDisabled = !completeness.ok || pendingLow.length > 0 || busy !== null;

  return (
    <div className="sd-form" data-testid="sd-form" data-scene={scene}>
      <header className="sd-form__head">
        <h1 className="sd-form__title">供需发布</h1>
        <p className="sd-form__sub" data-testid="sd-form-path">
          /match/sd/new · 员工代录
        </p>
      </header>

      <section className="sd-form__ai" data-testid="ai-panel">
        <div className="sd-form__ai-head">
          <span className="sd-form__ai-title">原文粘贴区</span>
          <Button
            theme="primary"
            size="small"
            data-testid="ai-extract"
            loading={busy === "extract"}
            disabled={busy !== null}
            onClick={onExtract}
          >
            AI 预填
          </Button>
        </div>
        <Textarea
          data-testid="ai-raw"
          value={raw}
          maxlength={600}
          placeholder="把客户群里的一段话粘在这里，AI 只做抽取，不替你决定"
          onChange={(value) => setRaw(String(value ?? ""))}
        />
        <p className="sd-form__ai-note" data-testid="ai-note">
          AI 预填只是草稿：结果写入后仍须逐项核对，低置信度字段标黄且必须逐项确认；字典字段只能从下拉中选择，AI 也不会替你算金额。
        </p>
        {extraction ? (
          <p className="sd-form__ai-trace" data-testid="ai-trace" data-applied={shownTrace.applied.join(",")}>
            已写入 {shownTrace.applied.length} 项
            {shownTrace.rejected.length ? `，丢弃字典外取值 ${shownTrace.rejected.length} 项` : ""}
            {shownTrace.truncated ? "，一句话描述已按 200 字截断" : ""}
          </p>
        ) : null}
      </section>

      <section className="sd-form__section" data-testid="section-dict">
        <h2 className="sd-form__legend">基础信息</h2>
        <div className="sd-form__grid">
          {DICT_RENDER.map((key) => {
            const evidence = evidenceOf(key);
            const level = evidence ? classifyConfidence(evidence.confidence) : null;
            const isLow = lowKeys.indexOf(key) >= 0;
            const isPending = isLow && confirmed.indexOf(key) < 0;
            const aiState = isLow ? (isPending ? "pending" : "confirmed") : evidence ? "confirmed" : "empty";
            const required = REQUIRED_KEYS.indexOf(key) >= 0;
            return (
              <div
                className={`sd-form__row${isPending ? " is-low" : ""}`}
                key={key}
                data-testid={`field-${key}`}
                data-field-key={key}
                data-dict="true"
                data-required={required ? "true" : "false"}
                data-conf-state={aiState}
              >
                <label className="sd-form__label" id={`label-${key}`}>
                  {DICT_LABELS[key]}
                  {required ? <span className="sd-form__req">*</span> : null}
                  {evidence ? (
                    <EvidenceHint fieldKey={key} evidence={evidence.evidence} raw={raw} confidence={evidence.confidence} />
                  ) : null}
                  {evidence ? <span className="sd-form__src">AI</span> : null}
                </label>
                <div className="sd-form__control">
                  <Select
                    data-testid={`select-${key}`}
                    aria-labelledby={`label-${key}`}
                    value={(form[key] as string) ?? undefined}
                    options={optionsFor(key)}
                    placeholder={`请选择${DICT_LABELS[key]}`}
                    filterable={false}
                    creatable={false}
                    onChange={(value) => setDict(key, (value as string) ?? null)}
                  />
                </div>
                {key === "visibility" ? (
                  <p className="sd-form__hint" data-testid="visibility-hint">
                    敏感需求默认仅员工撮合；改为会员可见前请与需求方确认可披露范围。
                  </p>
                ) : null}
                {isPending ? (
                  <div className="sd-form__lowbar" data-testid={`low-${key}`}>
                    <span className="sd-form__lowtext">
                      低置信度（{CONFIDENCE_LABEL[level ?? "low"]}，{Math.round((evidence?.confidence ?? 0) * 100)}%），请逐项确认
                    </span>
                    <Button
                      size="small"
                      variant="outline"
                      data-testid={`confirm-${key}`}
                      onClick={() => confirmLow(key)}
                    >
                      已核对
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="sd-form__section" data-testid="section-text">
        <h2 className="sd-form__legend">文字描述</h2>
        <div className={`sd-form__row${completeness.missing.indexOf("summary") >= 0 ? " is-error" : ""}`} data-testid="field-summary">
          <label className="sd-form__label" id="label-summary">
            一句话描述<span className="sd-form__req">*</span>
            {evidenceOf("summary") ? (
              <EvidenceHint
                fieldKey="summary"
                evidence={evidenceOf("summary")!.evidence}
                raw={raw}
                confidence={evidenceOf("summary")!.confidence}
              />
            ) : null}
          </label>
          <div className="sd-form__control">
            <Input
              data-testid="input-summary"
              value={form.summary}
              maxlength={SUMMARY_MAX}
              placeholder="不超过 200 字，写清要什么 / 有什么"
              onChange={(value) => setForm((prev) => ({ ...prev, summary: String(value ?? "") }))}
            />
            <span className="sd-form__counter" data-testid="summary-counter">
              {form.summary.length} / {SUMMARY_MAX}
            </span>
          </div>
        </div>
        <div className="sd-form__row" data-testid="field-detail">
          <label className="sd-form__label" id="label-detail">
            补充说明（可选）
            {evidenceOf("detail") ? (
              <EvidenceHint
                fieldKey="detail"
                evidence={evidenceOf("detail")!.evidence}
                raw={raw}
                confidence={evidenceOf("detail")!.confidence}
              />
            ) : null}
          </label>
          <div className="sd-form__control">
            <Textarea
              data-testid="input-detail"
              value={form.detail}
              placeholder="可留空。补充交付条件、对接窗口等"
              onChange={(value) => setForm((prev) => ({ ...prev, detail: String(value ?? "") }))}
            />
          </div>
        </div>
      </section>

      <section className="sd-form__section" data-testid="section-preview">
        <h2 className="sd-form__legend">提交预览</h2>
        <dl className="sd-form__preview" data-testid="preview">
          <dt>发布企业</dt>
          <dd data-testid="pv-publisher">{labelOf(companyOptions, form.publisher) || "未选择"}</dd>
          <dt>类型</dt>
          <dd data-testid="pv-type">{labelOf(SD_TYPES, form.type) || "未选择"}</dd>
          <dt>所属行业</dt>
          <dd data-testid="pv-industry">{labelOf(INDUSTRIES, form.industry) || "未选择"}</dd>
          <dt>供需类别</dt>
          <dd data-testid="pv-category">{labelOf(CATEGORIES, form.category) || "未选择"}</dd>
          <dt>预算档位</dt>
          <dd data-testid="pv-budget">{labelOf(DICT_OPTIONS.budget_tier, form.budget_tier) || "未选择"}</dd>
          <dt>可见范围</dt>
          <dd data-testid="pv-visibility">{labelOf(VISIBILITIES, form.visibility) || "未选择"}</dd>
          <dt>期望对接时间</dt>
          <dd data-testid="pv-window">{labelOf(EXPIRY_WINDOWS, form.expected_window) || "未选择"}</dd>
        </dl>
      </section>

      <p className="sd-form__missing" data-testid="missing-hint" data-missing={completeness.missing.join(",")}>
        {completeness.ok
          ? "必填项已齐，可保存草稿或提交审核。"
          : `还有 ${completeness.missing.length + completeness.unconfirmedLow.length} 项待完成：${
              [...completeness.missingLabels, ...completeness.unconfirmedLow.map((k) => (DICT_LABELS[k as DictKey] ?? k) + "（待确认）")].join("、")
            }`}
      </p>

      <footer className="sd-form__foot">
        <Button
          data-testid="btn-draft"
          variant="outline"
          loading={busy === "draft"}
          disabled={busy !== null}
          onClick={onSaveDraft}
        >
          保存草稿
        </Button>
        <Button
          data-testid="btn-submit"
          theme="primary"
          loading={busy === "review"}
          disabled={submitDisabled}
          onClick={onSubmit}
        >
          提交审核
        </Button>
        <span className="sd-form__footnote" data-testid="no-publish">
          本页不提供直接发布入口；提交后进入审核与 AI 复核队列。
        </span>
      </footer>

      {draftInfo ? (
        <p className="sd-form__result" data-testid="result-banner" data-api-count={JSON.stringify(api.counts)}>
          {draftInfo}
        </p>
      ) : null}

      <Dialog
        visible={confirmOpen}
        header="提交审核"
        data-testid="dialog-submit"
        onClose={() => setConfirmOpen(false)}
        onConfirm={doSubmit}
        confirmBtn="确认提交"
        cancelBtn="再核对一遍"
      >
        <p>提交后进入审核与 AI 复核队列，审核通过前不会对外展示。确认提交？</p>
        <p className="sd-form__dialog-note">
          发布企业：{labelOf(companyOptions, form.publisher) || "未选择"}｜可见范围：
          {labelOf(VISIBILITIES, form.visibility) || "未选择"}
        </p>
      </Dialog>
    </div>
  );
}
