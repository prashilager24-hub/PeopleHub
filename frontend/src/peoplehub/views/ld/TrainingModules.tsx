import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { BookOpen, Users, CheckCircle2, Clock, Plus, Search, FileText } from "lucide-react";
import { Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Tab, Tabs, Textarea, addToast } from "@/components/ui";
import { Header, Stat, fail, ok, useLoad } from "@/peoplehub/views/hrms/common";

export const LD_BASE = "/t2.0/authentificationUtilization/ld";

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiModule {
  id: number; title: string; category: string | null; subcategory: string | null;
  duration_hours: number | null; status: string; description: string | null;
  created_by_name: string | null; trainee_count: number; material_count: number;
}
interface ApiCategory { id: number; name: string; subcategories: { id: number; name: string }[] }


// ── UI types ──────────────────────────────────────────────────────────────────
interface Module {
  id: number; title: string; category: string; subcategory: string;
  trainer: string; description: string; duration: string; status: string;
  enrolments: number; materialCount: number;
}

const STATUS_COLOR: Record<string, "default" | "primary" | "success" | "warning"> = {
  Draft: "default", Active: "success", Archived: "default",
};

// ── Main page ─────────────────────────────────────────────────────────────────
export function TrainingModules() {
  const navigate = useNavigate();
  const { d: apiModules, loading, load } = useLoad<ApiModule[]>(LD_BASE + "/modules");
  const { d: apiCategories } = useLoad<ApiCategory[]>(LD_BASE + "/settings/categories");

  const CATEGORIES = useMemo<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {};
    (apiCategories ?? []).forEach((c) => { map[c.name] = c.subcategories.map((s) => s.name); });
    return map;
  }, [apiCategories]);

  const ALL_CATEGORIES = useMemo(() => Object.keys(CATEGORIES), [CATEGORIES]);

  const modules = useMemo<Module[]>(() => (apiModules ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    category: m.category ?? "—",
    subcategory: m.subcategory ?? "—",
    trainer: m.created_by_name ?? "—",
    description: m.description ?? "",
    duration: m.duration_hours != null ? `${m.duration_hours} hrs` : "—",
    status: m.status,
    enrolments: m.trainee_count ?? 0,
    materialCount: m.material_count ?? 0,
  })), [apiModules]);

  const stats = useMemo(() => ({
    active: modules.filter((m) => m.status === "Active").length,
    enrolments: modules.reduce((a, m) => a + m.enrolments, 0),
    materials: modules.reduce((a, m) => a + m.materialCount, 0),
  }), [modules]);

  const [view, setView] = useState<"catalogue" | "library">("catalogue");
  const [catTab, setCatTab] = useState("All");
  const [filterCat, setFilterCat] = useState("");
  const [filterSub, setFilterSub] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const categories = ["All", ...ALL_CATEGORIES];

  const filteredModules = useMemo(() => modules.filter((m) => {
    if (catTab !== "All" && m.category !== catTab) return false;
    if (filterCat && m.category !== filterCat) return false;
    if (filterSub && m.subcategory !== filterSub) return false;
    if (filterStatus && m.status !== filterStatus) return false;
    if (search && !m.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [modules, catTab, filterCat, filterSub, filterStatus, search]);

  const subcatOptions = filterCat ? (CATEGORIES[filterCat] ?? []) : [];

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Training Modules" sub="Learning catalogue with categories, materials and trainee management.">
        <Button size="sm" color="primary" startContent={<Plus size={15} />} onPress={() => setCreateOpen(true)}>
          Create module
        </Button>
      </Header>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Total modules" value={modules.length} icon={BookOpen} />
        <Stat label="Active modules" value={stats.active} icon={CheckCircle2} tone="emerald" />
        <Stat label="Trainee enrolments" value={stats.enrolments} icon={Users} tone="sky" />
        <Stat label="Materials" value={stats.materials} icon={Clock} tone="amber" />
      </div>

      {/* View toggle */}
      <div className="flex gap-2">
        {(["catalogue", "library"] as const).map((v) => (
          <button key={v}
            className={`px-4 py-1.5 text-sm font-medium border transition-colors capitalize ${view === v ? "border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500" : "border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-400"}`}
            onClick={() => setView(v)}
          >{v === "library" ? "Material Library" : "Catalogue"}</button>
        ))}
      </div>

      {view === "catalogue" ? (
        <Card className="p-0">
          {/* Category tabs */}
          <div className="px-4 pt-3 border-b border-ink-100 dark:border-white/10">
            <Tabs selectedKey={catTab} onSelectionChange={(k) => { setCatTab(String(k)); setFilterSub(""); }}>
              {categories.map((c) => <Tab key={c} title={c} />)}
            </Tabs>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100 dark:border-white/10">
            <Input size="sm" placeholder="Search modules…" startContent={<Search size={14} className="text-ink-400" />}
              className="w-52" value={search} onValueChange={setSearch} />
            <Select size="sm" placeholder="Category" className="w-40" selectedKeys={filterCat ? [filterCat] : []}
              onSelectionChange={(k) => { setFilterCat(Array.from(k)[0] as string ?? ""); setFilterSub(""); }}>
              {ALL_CATEGORIES.map((c) => <SelectItem key={c}>{c}</SelectItem>)}
            </Select>
            {subcatOptions.length > 0 && (
              <Select size="sm" placeholder="Sub-category" className="w-44" selectedKeys={filterSub ? [filterSub] : []}
                onSelectionChange={(k) => setFilterSub(Array.from(k)[0] as string ?? "")}>
                {subcatOptions.map((s) => <SelectItem key={s}>{s}</SelectItem>)}
              </Select>
            )}
            <Select size="sm" placeholder="Status" className="w-32" selectedKeys={filterStatus ? [filterStatus] : []}
              onSelectionChange={(k) => setFilterStatus(Array.from(k)[0] as string ?? "")}>
              {["Draft", "Active", "Archived"].map((s) => <SelectItem key={s}>{s}</SelectItem>)}
            </Select>
            {(filterCat || filterSub || filterStatus || search) && (
              <button className="text-xs text-brand-600 hover:underline" onClick={() => { setFilterCat(""); setFilterSub(""); setFilterStatus(""); setSearch(""); }}>
                Clear filters
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Created by</th>
                  <th className="px-4 py-2.5 text-right">Trainees</th>
                  <th className="px-4 py-2.5 text-right">Materials</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-400">Loading…</td></tr>
                ) : filteredModules.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-400">
                    {modules.length === 0 ? "No modules yet. Create the first one." : "No modules match the current filters."}
                  </td></tr>
                ) : filteredModules.map((m) => (
                  <tr key={m.id}
                    className="border-b border-ink-50 dark:border-white/5 hover:bg-ink-50 dark:hover:bg-white/5 cursor-pointer transition-colors"
                    onClick={() => navigate(`/hub/ld/training/${m.id}`)}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900 dark:text-white">{m.title}</p>
                      <p className="text-xs text-ink-400 mt-0.5">{m.subcategory} · {m.duration}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{m.category}</td>
                    <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{m.trainer}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{m.enrolments}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{m.materialCount}</td>
                    <td className="px-4 py-3">
                      <Chip size="sm" variant="flat" color={STATUS_COLOR[m.status] ?? "default"}>{m.status}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <MaterialLibrary modules={apiModules ?? []} />
      )}

      <CreateModuleModal
        open={createOpen}
        categories={CATEGORIES}
        onClose={() => setCreateOpen(false)}
        onCreated={() => { load(); setCreateOpen(false); }}
      />
    </section>
  );
}

// ── Material library (shows all materials across all modules) ─────────────────
function MaterialLibrary({ modules }: { modules: ApiModule[] }) {
  const [libType, setLibType] = useState("");
  const [libCat, setLibCat] = useState("");
  const [libSearch, setLibSearch] = useState("");

  // Load materials for each module that has them
  // For now, show a summary table with module + material_count; individual materials visible in Module Detail
  const rows = modules.filter((m) => m.material_count > 0);

  const filtered = rows.filter((m) => {
    if (libCat && m.category !== libCat) return false;
    if (libSearch && !m.title.toLowerCase().includes(libSearch.toLowerCase())) return false;
    return true;
  });

  const allCats = [...new Set(modules.map((m) => m.category).filter(Boolean))] as string[];

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100 dark:border-white/10">
        <Input size="sm" placeholder="Search modules…" startContent={<Search size={14} className="text-ink-400" />}
          className="w-52" value={libSearch} onValueChange={setLibSearch} />
        <Select size="sm" placeholder="Category" className="w-40" selectedKeys={libCat ? [libCat] : []}
          onSelectionChange={(k) => setLibCat(Array.from(k)[0] as string ?? "")}>
          {allCats.map((c) => <SelectItem key={c}>{c}</SelectItem>)}
        </Select>
        {(libType || libCat || libSearch) && (
          <button className="text-xs text-brand-600 hover:underline" onClick={() => { setLibType(""); setLibCat(""); setLibSearch(""); }}>Clear</button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
              <th className="px-4 py-2.5">Module</th>
              <th className="px-4 py-2.5">Category</th>
              <th className="px-4 py-2.5">Sub-category</th>
              <th className="px-4 py-2.5 text-right">Files</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-ink-400">
                No materials uploaded yet. Open a module to upload files.
              </td></tr>
            ) : filtered.map((m) => (
              <tr key={m.id} className="border-b border-ink-50 dark:border-white/5 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <FileText size={14} className="text-ink-400 shrink-0" />
                    <span className="font-medium text-ink-900 dark:text-white">{m.title}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{m.category ?? "—"}</td>
                <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{m.subcategory ?? "—"}</td>
                <td className="px-4 py-3 text-right tabular-nums">{m.material_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── Create Module modal ───────────────────────────────────────────────────────
function CreateModuleModal({ open, categories, onClose, onCreated }: {
  open: boolean;
  categories: Record<string, string[]>;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    title: "", category: "", subcategory: "", description: "", durationHours: "", status: "Draft",
  });
  const [saving, setSaving] = useState(false);
  const { d: apiCategories } = useLoad<{ id: number; name: string; subcategories: { id: number; name: string }[] }[]>(
    LD_BASE + "/settings/categories"
  );

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const subcats = form.category ? (categories[form.category] ?? []) : [];
  const categoryMap = useMemo(() => {
    const m: Record<string, number> = {};
    (apiCategories ?? []).forEach((c) => { m[c.name] = c.id; });
    return m;
  }, [apiCategories]);
  const subcatMap = useMemo(() => {
    const m: Record<string, number> = {};
    (apiCategories ?? []).forEach((c) => c.subcategories.forEach((s) => { m[s.name] = s.id; }));
    return m;
  }, [apiCategories]);

  async function submit() {
    if (!form.title.trim() || !form.category) {
      addToast({ title: "Required fields missing", description: "Module title and category are required.", color: "danger" }); return;
    }
    setSaving(true);
    try {
      await axios.post(LD_BASE + "/modules", {
        title: form.title.trim(),
        categoryId: categoryMap[form.category] ?? undefined,
        subcategoryId: form.subcategory ? (subcatMap[form.subcategory] ?? undefined) : undefined,
        description: form.description || undefined,
        durationHours: form.durationHours ? parseFloat(form.durationHours) : undefined,
        status: form.status,
      });
      ok("Module created", `"${form.title}" saved.`);
      setForm({ title: "", category: "", subcategory: "", description: "", durationHours: "", status: "Draft" });
      onCreated();
    } catch (e) {
      fail("Could not create module")(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} size="2xl">
      <ModalContent>
        <ModalHeader>Create training module</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Input label="Module title" placeholder="e.g. Advanced React & Next.js" isRequired value={form.title} onValueChange={set("title")} />
          <div className="grid grid-cols-2 gap-4">
            <Select label="Category" isRequired placeholder="Select category" selectedKeys={form.category ? [form.category] : []}
              onSelectionChange={(k) => { setForm((f) => ({ ...f, category: Array.from(k)[0] as string ?? "", subcategory: "" })); }}>
              {Object.keys(categories).map((c) => <SelectItem key={c}>{c}</SelectItem>)}
            </Select>
            <Select label="Sub-category" placeholder={subcats.length ? "Select sub-category" : "Pick category first"} isDisabled={!subcats.length}
              selectedKeys={form.subcategory ? [form.subcategory] : []}
              onSelectionChange={(k) => set("subcategory")(Array.from(k)[0] as string ?? "")}>
              {subcats.map((s) => <SelectItem key={s}>{s}</SelectItem>)}
            </Select>
          </div>
          <Textarea label="Description" placeholder="What will trainees learn?" minRows={2} value={form.description} onValueChange={set("description")} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Duration (hours)" placeholder="e.g. 4" type="number" value={form.durationHours} onValueChange={set("durationHours")} />
            <Select label="Status" selectedKeys={[form.status]}
              onSelectionChange={(k) => set("status")(Array.from(k)[0] as string ?? "Draft")}>
              {["Draft", "Active", "Archived"].map((s) => <SelectItem key={s}>{s}</SelectItem>)}
            </Select>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" onPress={submit} isLoading={saving}>Create module</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
