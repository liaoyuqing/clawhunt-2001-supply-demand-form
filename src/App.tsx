import { useEffect, useState } from "react";
import { Loading } from "tdesign-react";
import type { Company, ExtractResult, FieldKey, FormValue } from "./types";
import { buildExtraction, fetchCompanies } from "./lib/mockApi";
import { applyExtraction, emptyForm } from "./lib/formModel";
import { SupplyDemandForm } from "./components/SupplyDemandForm";
import type { Scene } from "./components/SupplyDemandForm";

/**
 * 演示外壳：?scene=before|after|low 只为截图与评审能一键复现三种状态，
 * 状态的真正来源是 SupplyDemandForm 内部的抽取结果与确认集合；删掉这个参数
 * 不影响 tests/ 下任何一条断言（用例都直接挂组件）。
 */
function readScene(): Scene {
  const raw = new URLSearchParams(window.location.search).get("scene");
  if (raw === "after" || raw === "low") return raw;
  return "before";
}

interface Seed {
  form: FormValue;
  extraction: ExtractResult | null;
  confirmed: FieldKey[];
}

function seedFor(scene: Scene, companies: Company[]): Seed {
  if (scene === "before") return { form: emptyForm(), extraction: null, confirmed: [] };
  const result = buildExtraction(scene);
  const outcome = applyExtraction(emptyForm(), result);
  // 发布企业由员工在 CRM 选择器里手动选，AI 不预填（演示种子取名录第一家）
  const form: FormValue = { ...outcome.next, publisher: companies[0]?.id ?? null };
  if (scene === "after") return { form, extraction: result, confirmed: [] };
  // low：只确认一部分低置信度字段，其余保持待确认，界面即呈现标黄提示
  const confirmed = (["type", "visibility"] as FieldKey[]).filter((key) =>
    result.fields.some((field) => field.key === key),
  );
  return { form, extraction: result, confirmed };
}

export default function App() {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [scene] = useState<Scene>(readScene);

  useEffect(() => {
    let alive = true;
    fetchCompanies().then((list) => {
      if (alive) setCompanies(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!companies) {
    return (
      <div className="app-loading">
        <Loading loading={true} text="加载会员企业名录…" />
      </div>
    );
  }

  const seed = seedFor(scene, companies);
  return (
    <div className="app-shell">
      <aside className="app-side">
        <div className="app-brand">会员空间平台</div>
        <nav className="app-nav">
          <span className="app-nav__item">工作台</span>
          <span className="app-nav__item is-active">供需与匹配</span>
          <span className="app-nav__item">资源对接</span>
          <span className="app-nav__item">招商工作台</span>
        </nav>
        <div className="app-user">员工代录 · 运营组</div>
      </aside>
      <main className="app-main">
        <SupplyDemandForm
          companies={companies}
          scene={scene}
          initial={seed.form}
          initialExtraction={seed.extraction}
          initialConfirmed={seed.confirmed}
        />
      </main>
    </div>
  );
}
