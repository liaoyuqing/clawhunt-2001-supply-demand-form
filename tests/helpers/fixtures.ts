import type { Company, FieldKey, FormValue } from "../../src/types";
import { EMPTY_FORM } from "../../src/types";
import { applyExtraction, emptyForm } from "../../src/lib/formModel";
import { COMPANIES, buildExtraction } from "../../src/lib/mockApi";

export const COMPANIES_FIXTURE: Company[] = COMPANIES;

export function completeForm(): FormValue {
  const result = buildExtraction("after");
  const outcome = applyExtraction(emptyForm(), result);
  const next: FormValue = {
    ...outcome.next,
    publisher: "c_1001",
    summary: outcome.next.summary || "两条产线闲置加工能力对外共享",
  };
  return next;
}

export function blank(): FormValue {
  return { ...EMPTY_FORM };
}

export const CONFIRMED_ALL: FieldKey[] = ["type", "category", "industry", "expected_window", "budget_tier", "visibility"];
