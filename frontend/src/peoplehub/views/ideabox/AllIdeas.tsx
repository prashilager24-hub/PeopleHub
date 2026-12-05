/** Idea Box → All Ideas: every idea from everyone (read only), with search, department and sort. Super Admin and HR only. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lightbulb, Lock, Search } from "lucide-react";
import { Button, Input, Select, SelectItem, Spinner } from "@/components/ui";
import { hasModuleAccess, myUserId } from "@/lib/permissions";
import { IdeaCard } from "./IdeaCard";
import { type Idea, errText, ideaApi } from "./api";
import { DARK_BTN, MY_IDEAS_PAGE, canSeeAllIdeas } from "./pages";

const ALL = "__all";

export function AllIdeas() {
  if (!canSeeAllIdeas()) {
    return (
      <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 border border-ink-200 bg-white p-8 text-center dark:border-white/10 dark:bg-ink-800">
        <Lock size={28} className="text-brand-500" />
        <p className="text-lg font-bold text-ink-900 dark:text-white">All Ideas is for HR and the Super Admin</p>
        <p className="text-sm text-ink-500">Your own ideas are in My Ideas.</p>
      </div>
    );
  }
  return <AllIdeasList />;
}

function AllIdeasList() {
  const nav = useNavigate();
  const me = myUserId();
  const canSubmit = hasModuleAccess(MY_IDEAS_PAGE.access, "create");
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState(ALL);
  const [sort, setSort] = useState<"new" | "old">("new");

  const load = useCallback(() => {
    setErr("");
    ideaApi.all().then(setIdeas).catch((e) => setErr(errText(e, "Could not load ideas.")));
  }, []);
  useEffect(load, [load]);

  const depts = useMemo(() => [...new Set((ideas ?? []).map((i) => i.by.department || "No department"))].sort(), [ideas]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = (ideas ?? []).filter((i) => {
      if (dept !== ALL && (i.by.department || "No department") !== dept) return false;
      const hay = `${i.text} ${i.by.name}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    return sort === "new" ? list : [...list].reverse();
  }, [ideas, q, dept, sort]);
  const people = useMemo(() => new Set((ideas ?? []).map((i) => i.by.userId)).size, [ideas]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 dark:text-white">All Ideas</h1>
          {ideas && <p className="mt-1 text-sm text-ink-500">{ideas.length} {ideas.length === 1 ? "idea" : "ideas"} from {people} {people === 1 ? "person" : "people"}</p>}
        </div>
        {canSubmit && <Button className={DARK_BTN} startContent={<Lightbulb size={15} />} onPress={() => nav(MY_IDEAS_PAGE.href)}>Submit an idea</Button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_220px_160px]">
        <Input aria-label="Search ideas" placeholder="Search ideas or names" value={q} onValueChange={setQ} startContent={<Search size={15} className="text-ink-400" />} isClearable onClear={() => setQ("")} />
        <Select aria-label="Department" selectedKeys={[dept]} onSelectionChange={(k) => setDept(String([...k][0] ?? ALL))}>
          {[<SelectItem key={ALL}>All departments</SelectItem>, ...depts.map((d) => <SelectItem key={d}>{d}</SelectItem>)]}
        </Select>
        <Select aria-label="Sort" selectedKeys={[sort]} onSelectionChange={(k) => setSort(([...k][0] as "new" | "old") ?? "new")}>
          <SelectItem key="new">Newest first</SelectItem>
          <SelectItem key="old">Oldest first</SelectItem>
        </Select>
      </div>

      {err ? (
        <div className="flex items-center gap-3 border border-rose-500/40 bg-rose-500/5 p-4 text-sm"><span className="flex-1">{err}</span><Button size="sm" variant="bordered" onPress={load}>Retry</Button></div>
      ) : !ideas ? (
        <div className="flex justify-center p-10"><Spinner /></div>
      ) : shown.length === 0 ? (
        <div className="border border-dashed border-ink-300 p-10 text-center text-sm text-ink-500 dark:border-white/15">
          {ideas.length === 0 ? "No ideas in the box yet. Be the first to drop one." : "No ideas match your search."}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((i) => <IdeaCard key={i.id} idea={i} mine={i.by.userId === me} />)}
        </div>
      )}
    </div>
  );
}
