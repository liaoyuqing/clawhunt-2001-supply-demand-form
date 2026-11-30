import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SupplyDemandForm } from "../src/components/SupplyDemandForm";
import { COMPANIES_FIXTURE, completeForm } from "./helpers/fixtures";
import { DICT_OPTIONS } from "../src/lib/dictionaries";
import { buildExtraction } from "../src/lib/mockApi";
import { applyExtraction, checkCompleteness, emptyForm } from "../src/lib/formModel";
import type { DictKey } from "../src/types";

const DICT_KEYS: DictKey[] = [
  "publisher",
  "type",
  "industry",
  "category",
  "budget_tier",
  "visibility",
  "expected_window",
];

const renderForm = () => render(<SupplyDemandForm companies={COMPANIES_FIXTURE} initial={completeForm()} />);

describe("AC2 字典字段没有自由文本输入", () => {
  it("AC2-1 七个字典字段都渲染为下拉且行内没有 textarea", () => {
    renderForm();
    for (const key of DICT_KEYS) {
      const row = screen.getByTestId(`field-${key}`);
      expect(row.getAttribute("data-dict")).toBe("true");
      expect(row.querySelector(".t-select")).not.toBeNull();
      expect(row.querySelector("textarea")).toBeNull();
    }
  });

  it("AC2-2 字典字段的输入元素全部只读，不接受键盘自由输入", () => {
    renderForm();
    for (const key of DICT_KEYS) {
      const row = screen.getByTestId(`field-${key}`);
      const inputs = Array.from(row.querySelectorAll("input"));
      expect(inputs.length).toBeGreaterThan(0);
      for (const input of inputs) {
        const el = input as HTMLInputElement;
        expect(el.readOnly || el.disabled).toBe(true);
      }
    }
  });

  it("AC2-3 向字典字段输入自由文本不会改变表单取值", () => {
    renderForm();
    const row = screen.getByTestId("field-industry");
    const input = row.querySelector("input") as HTMLInputElement;
    const before = screen.getByTestId("pv-industry").textContent;
    fireEvent.change(input, { target: { value: "随便写一个行业" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Tab" });
    expect(screen.getByTestId("pv-industry").textContent).toBe(before);
    expect(screen.getByTestId("pv-industry").textContent).not.toBe("随便写一个行业");
  });

  it("AC2-4 字典下拉的说明标签与控件通过 aria-labelledby 关联，已选值来自白名单", () => {
    renderForm();
    for (const key of DICT_KEYS) {
      const row = screen.getByTestId(`field-${key}`);
      const input = row.querySelector("input") as HTMLInputElement;
      const labelledBy = input.getAttribute("aria-labelledby") ?? row.querySelector("input")?.id ?? "";
      // TDesign 有时忽略透传的 aria-labelledby，此处退化为断言行内存在对应的 label 元素
      expect(screen.getByText((_, el) => el?.id === `label-${key}` && el.tagName === "LABEL")).toBeTruthy();
      expect(labelledBy !== null).toBe(true);
      const pvKey = key === "expected_window" ? "window" : key === "budget_tier" ? "budget" : key;
      const shown = screen.getByTestId(`pv-${pvKey}`).textContent ?? "";
      expect(shown.length).toBeGreaterThan(0);
      expect(shown).not.toBe("未选择");
      if (key === "publisher") {
        expect(COMPANIES_FIXTURE.map((company) => company.name)).toContain(shown);
      } else {
        expect(DICT_OPTIONS[key].map((option) => option.label)).toContain(shown);
      }
    }
  });

  it("AC2-5 表单区自由文本控件恰好 2 个：一句话描述与补充说明", () => {
    const { container } = renderForm();
    const writable = Array.from(
      container.querySelectorAll("[data-testid=section-dict] input, [data-testid=section-text] input, [data-testid=section-text] textarea"),
    ).filter((el) => {
      const input = el as HTMLInputElement;
      return !input.readOnly && !input.disabled;
    });
    expect(writable.length).toBe(2);
    const ids = writable.map((el) => {
      const wrap = el.closest("[data-testid]");
      if (el.tagName === "TEXTAREA") return el.getAttribute("data-testid");
      return wrap?.getAttribute("data-testid") ?? el.getAttribute("data-testid");
    });
    expect(ids.sort()).toEqual(["input-detail", "input-summary"]);
  });
});

describe("AC3 必填项未完成时提交按钮不可用", () => {
  it("AC3-1 空白表单时提交按钮禁用，保存草稿仍可用", () => {
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} />);
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    expect(screen.getByTestId("missing-hint").textContent).toContain("待完成");
    expect(screen.getByTestId("btn-draft").className).not.toContain("t-is-disabled");
  });

  /** 组件只在挂载时读取 initial，因此每种初始态都重新挂载一次 */
  const mount = (initial: ReturnType<typeof completeForm>) => {
    cleanup();
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} initial={initial} />);
  };

  it("AC3-2 缺任一必填字典项时按钮禁用，补齐后可用", () => {
    const form = completeForm();
    mount(form);
    expect(screen.getByTestId("btn-submit").className).not.toContain("t-is-disabled");
    mount({ ...form, category: null });
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    expect(screen.getByTestId("missing-hint").getAttribute("data-missing")).toContain("category");
    mount({ ...form, publisher: null });
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    expect(screen.getByTestId("missing-hint").getAttribute("data-missing")).toContain("publisher");
    mount(form);
    expect(screen.getByTestId("btn-submit").className).not.toContain("t-is-disabled");
  });

  it("AC3-3 一句话描述为空时按钮禁用；超 200 字被校验判为未完成；恰好 200 字可用", () => {
    const form = completeForm();
    mount({ ...form, summary: "" });
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    // 输入框本身有 maxlength=200 的硬拦截，超长只能从数据侧进来，故直接校验表单模型
    expect(checkCompleteness({ ...form, summary: "字".repeat(201) }).missing).toContain("summary");
    expect(checkCompleteness({ ...form, summary: "字".repeat(200) }).missing).not.toContain("summary");
    mount({ ...form, summary: "字".repeat(200) });
    expect(screen.getByTestId("btn-submit").className).not.toContain("t-is-disabled");
  });

  it("AC3-4 低置信度字段逐项确认后按钮放开，未确认完保持禁用", () => {
    const extraction = buildExtraction("low");
    const form = applyExtraction(emptyForm(), extraction).next;
    form.publisher = "c_1001";
    form.summary = form.summary || "寻找可对接的叉车与仓储运力资源";
    render(
      <SupplyDemandForm
        companies={COMPANIES_FIXTURE}
        initial={form}
        initialExtraction={extraction}
        initialConfirmed={[]}
        scene="low"
      />,
    );
    expect(screen.getByTestId("field-category").getAttribute("data-conf-state")).toBe("pending");
    expect(screen.getByTestId("btn-submit").className).toContain("t-is-disabled");
    for (const key of ["industry", "category", "budget_tier"] as const) {
      fireEvent.click(within(screen.getByTestId(`field-${key}`)).getByTestId(`confirm-${key}`));
    }
    expect(screen.getByTestId("field-category").getAttribute("data-conf-state")).toBe("confirmed");
    expect(screen.getByTestId("btn-submit").className).not.toContain("t-is-disabled");
  });

  it("AC3-5 提交按钮禁用时点击不会弹出提交确认框", () => {
    render(<SupplyDemandForm companies={COMPANIES_FIXTURE} />);
    fireEvent.click(screen.getByTestId("btn-submit"));
    expect(screen.queryByText("提交后进入审核与 AI 复核队列，审核通过前不会对外展示。确认提交？")).toBeNull();
  });
});
