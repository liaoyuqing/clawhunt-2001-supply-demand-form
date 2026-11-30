import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { SupplyDemandForm } from "../src/components/SupplyDemandForm";
import { COMPANIES_FIXTURE } from "./helpers/fixtures";
import { api, buildExtraction, classifyConfidence } from "../src/lib/mockApi";
import { applyExtraction, dictValueAccepted, emptyForm } from "../src/lib/formModel";

describe("AC1 预填前 / 预填后 / 低置信度提示三种状态", () => {
  beforeEach(() => {
    api.reset();
  });

  it("AC1-1 预填前：表单为空、无置信度徽标、提交按钮禁用", () => {
    const { container } = render(<SupplyDemandForm companies={COMPANIES_FIXTURE} scene="before" />);
    expect(screen.getByTestId("sd-form").getAttribute("data-scene")).toBe("before");
    expect(container.querySelectorAll("[data-testid^=badge-]").length).toBe(0);
    expect(screen.getByTestId("pv-type").textContent).toBe("未选择");
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
  });

  it("AC1-2 预填后：字段被写入，每个 AI 字段带置信度徽标与原文依据片段", () => {
    const extraction = buildExtraction("after");
    const form = applyExtraction(emptyForm(), extraction).next;
    render(
      <SupplyDemandForm companies={COMPANIES_FIXTURE} initial={form} initialExtraction={extraction} scene="after" />,
    );
    expect(screen.getByTestId("sd-form").getAttribute("data-scene")).toBe("after");
    for (const field of extraction.fields) {
      const badge = screen.getByTestId(`badge-${field.key}`);
      expect(badge.getAttribute("data-level")).toBe(classifyConfidence(field.confidence));
      expect(badge.textContent).toBeTruthy();
      expect(screen.getByTestId(`evidence-${field.key}`)).not.toBeNull();
      expect(screen.getByTestId(`mark-${field.key}`).textContent).toBe(field.evidence.snippet);
    }
    expect(screen.getByTestId("pv-type").textContent).toBe("供给");
    expect(screen.getByTestId("ai-trace").textContent).toContain("已写入");
  });

  it("AC1-3 低置信度提示：< 0.6 的字段标黄并给出逐项确认按钮", () => {
    const extraction = buildExtraction("low");
    const form = applyExtraction(emptyForm(), extraction).next;
    render(
      <SupplyDemandForm companies={COMPANIES_FIXTURE} initial={form} initialExtraction={extraction} scene="low" />,
    );
    const lowFields = extraction.fields.filter((field) => field.confidence < 0.6);
    expect(lowFields.length).toBeGreaterThan(0);
    for (const field of lowFields) {
      expect(classifyConfidence(field.confidence)).toBe("low");
      const row = screen.getByTestId(`field-${field.key}`);
      expect(row.className).toContain("is-low");
      expect(row.getAttribute("data-conf-state")).toBe("pending");
      const bar = screen.getByTestId(`low-${field.key}`);
      expect(bar.textContent).toContain("请逐项确认");
      expect(within(bar).getByTestId(`confirm-${field.key}`)).not.toBeNull();
    }
    const high = extraction.fields.find((field) => field.confidence >= 0.85)!;
    expect(screen.getByTestId(`field-${high.key}`).className).not.toContain("is-low");
  });

  it("AC1-4 三段阈值分界：0.6 与 0.85 各自落到对应档", () => {
    expect(classifyConfidence(0.95)).toBe("high");
    expect(classifyConfidence(0.85)).toBe("high");
    expect(classifyConfidence(0.8499)).toBe("medium");
    expect(classifyConfidence(0.6)).toBe("medium");
    expect(classifyConfidence(0.5999)).toBe("low");
    expect(classifyConfidence(0)).toBe("low");
  });

  it("AC1-5 AI 预填只是草稿：字典外取值被丢弃，不写入表单", () => {
    const extraction = buildExtraction("low");
    const dirty = {
      ...extraction,
      fields: [
        ...extraction.fields,
        {
          key: "budget_tier" as const,
          value: "预算大概 300000 元",
          confidence: 0.9,
          evidence: { snippet: "先挂个需求看看", start: 0, end: 8 },
        },
      ],
    };
    const outcome = applyExtraction(emptyForm(), dirty);
    expect(outcome.rejected).toContain("budget_tier");
    expect(outcome.next.budget_tier).not.toBe("预算大概 300000 元");
    expect(dictValueAccepted("budget_tier", outcome.next.budget_tier, COMPANIES_FIXTURE)).toBe(true);
  });

  it("AC1-6 低置信度字段未确认完时，即使必填项齐全提交按钮仍禁用", () => {
    const extraction = buildExtraction("low");
    const form = applyExtraction(emptyForm(), extraction).next;
    form.publisher = "c_1001";
    form.summary = form.summary || "寻找可对接的叉车与仓储运力资源";
    render(
      <SupplyDemandForm
        companies={COMPANIES_FIXTURE}
        initial={form}
        initialExtraction={extraction}
        initialConfirmed={["type", "visibility"]}
        scene="low"
      />,
    );
    expect(screen.getByTestId("sd-form").getAttribute("data-scene")).toBe("low");
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    expect(screen.getByTestId("missing-hint").textContent).toContain("待确认");
  });

  it("AC1-7 依据片段可回溯：徽标 pop 里的原文片段能在原文串里原样找到", () => {
    const extraction = buildExtraction("after");
    const form = applyExtraction(emptyForm(), extraction).next;
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} initial={form} initialExtraction={extraction} />);
    const mark = screen.getByTestId("mark-type").textContent ?? "";
    const raw = screen.getByTestId("ai-raw") as HTMLTextAreaElement;
    expect(raw.value).toContain(mark);
    expect(screen.getByTestId("pop-type").querySelector("mark")).not.toBeNull();
  });

  it("AC1-8 点击 AI 预填按钮会真实调用抽取桩并回写表单", async () => {
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} scene="after" />);
    fireEvent.click(screen.getByTestId("ai-extract"));
    await waitFor(() => expect(api.counts.extract).toBe(1));
    await waitFor(() => expect(screen.getByTestId("pv-type").textContent).toBe("供给"));
    expect(screen.getByTestId("ai-trace").textContent).toContain("已写入");
  });

  it("AC1-9 无直接发布入口：页面只提供保存草稿与提交审核", () => {
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} />);
    const buttons = Array.from(document.querySelectorAll("button")).map((el) => el.textContent ?? "");
    expect(buttons.some((text) => text.includes("发布"))).toBe(false);
    expect(screen.getByTestId("no-publish").textContent).toContain("不提供直接发布入口");
  });
});
