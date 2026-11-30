import { useEffect, useState } from "react";
import type { ConfidenceLevel, Evidence, FieldKey } from "../types";
import { classifyConfidence, CONFIDENCE_LABEL } from "../lib/mockApi";

export interface EvidenceHintProps {
  fieldKey: FieldKey;
  evidence: Evidence;
  raw: string;
  confidence: number;
}

/** 悬停显示原文依据片段并高亮：取值全部来自抽取接口返回的 evidence 下标，不做字符串猜测 */
export function EvidenceHint({ fieldKey, evidence, raw, confidence }: EvidenceHintProps) {
  const level: ConfidenceLevel = classifyConfidence(confidence);
  const start = Math.max(0, Math.min(evidence.start, raw.length));
  const end = Math.max(start, Math.min(evidence.end, raw.length));
  const before = raw.slice(0, start);
  const hit = raw.slice(start, end);
  const after = raw.slice(end);
  return (
    <span className="evidence-hint" data-testid={`evidence-${fieldKey}`} data-level={level}>
      <span className="evidence-hint__trigger" tabIndex={0} aria-describedby={`evidence-pop-${fieldKey}`}>
        <span className="badge" data-testid={`badge-${fieldKey}`} data-level={level}>
          {CONFIDENCE_LABEL[level]}
        </span>
        <span className="evidence-hint__score">{Math.round(confidence * 100)}%</span>
      </span>
      <span className="evidence-pop" role="tooltip" id={`evidence-pop-${fieldKey}`} data-testid={`pop-${fieldKey}`}>
        <span className="evidence-pop__title">原文依据</span>
        <span className="evidence-pop__text">
          {before}
          <mark className="evidence-pop__mark" data-testid={`mark-${fieldKey}`}>
            {hit}
          </mark>
          {after}
        </span>
      </span>
    </span>
  );
}

export function useHoverOpen(testId: string): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [testId]);
  return open;
}
