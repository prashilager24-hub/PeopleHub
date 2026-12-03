import { createContext, useContext, useEffect, useMemo, useState } from "react";

/**
 * Breadcrumbs, the same everywhere: "Section / Page" comes from the menu (pageMeta in Sidebar); a page that opens deeper
 * (a tab, one person, one quarter, "Appeal") adds the steps below its own name with useCrumbs. Every step but the last
 * links back; the page name links to the page itself.
 */
export interface Crumb { label: string; /** where the step links to; leave out for the step you are on */ to?: string }
const Ctx = createContext<{ extra: Crumb[]; setExtra: (c: Crumb[]) => void }>({ extra: [], setExtra: () => undefined });

export function CrumbsProvider({ children }: { children: React.ReactNode }) {
    const [extra, setExtra] = useState<Crumb[]>([]);
    const value = useMemo(() => ({ extra, setExtra }), [extra]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useExtraCrumbs = () => useContext(Ctx).extra;

/** Add the steps below this page's name; they go when the page does */
export function useCrumbs(crumbs: Crumb[]) {
    const { setExtra } = useContext(Ctx);
    const key = JSON.stringify(crumbs);
    useEffect(() => { setExtra(crumbs); return () => setExtra([]); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
