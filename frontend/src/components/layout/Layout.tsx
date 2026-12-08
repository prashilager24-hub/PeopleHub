// Layout.tsx
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import SwitchedUserBanner from "@/components/layout/SwitchedUserBanner";
import ForcePasswordChange from "@/components/auth/ForcePasswordChange";
import LocationGuard from "@/components/layout/LocationGuard";
import DocAckGate from "@/components/layout/DocAckGate";
import { FileViewerHost } from "@/components/files/FileViewer";
import { useEffect, useState } from "react";
import axios from "axios";
import { useLocation } from "react-router-dom";
import { CrumbsProvider } from "./crumbs";

function LayoutBody({ children }: { children: React.ReactNode }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
    const location = useLocation();

    // Access can change while someone is signed in (role, department or personal access): re-read it
    // when the app opens and reload once if the menu would be different
    useEffect(() => {
        if (!localStorage.getItem("authUserLD")) return;
        axios.get("/t2.0/authentificationUtilization/access/me")
            .then((res) => {
                const fresh = res.data?.response;
                if (!res.data?.status || !fresh) return;
                let joinedChanged = false;
                try {
                    const me = JSON.parse(localStorage.getItem("authUserLD") || "null");
                    if (me && fresh.joinedAt && me.joinedAt !== fresh.joinedAt) { me.joinedAt = fresh.joinedAt; localStorage.setItem("authUserLD", JSON.stringify(me)); joinedChanged = true; }
                    if (me && typeof fresh.isNewJoiner === "boolean" && me.isNewJoiner !== fresh.isNewJoiner) { me.isNewJoiner = fresh.isNewJoiner; localStorage.setItem("authUserLD", JSON.stringify(me)); joinedChanged = true; }
                } catch { /* ignore */ }
                const before = localStorage.getItem("roles");
                const next = JSON.stringify(fresh);
                if (before !== next) {
                    localStorage.setItem("roles", next);
                    let had = "";
                    try { had = JSON.parse(before || "{}").rolePrivileges ?? ""; } catch { /* ignore */ }
                    if (had !== fresh.rolePrivileges) window.location.reload();
                    else if (joinedChanged) window.location.reload();
                } else if (joinedChanged) window.location.reload();
            })
            .catch(() => undefined);
    }, []);
    const currentPage = location.pathname;
    return (

        <div className="h-screen flex overflow-hidden bg-ink-50 dark:bg-ink-950">

            {/* Sidebar */}
            <div className="h-full overflow-y-auto">
                <Sidebar
                    isOpen={sidebarOpen}
                    toggleSidebar={toggleSidebar}
                    currentPage={currentPage}
                />
            </div>

            {/* Right Side */}
            <div className="flex-1 flex flex-col h-full overflow-hidden">

                {/* Topbar (fixed) */}
                <div className="h-16 shrink-0">
                    <Topbar toggleSidebar={toggleSidebar} />
                </div>

                {/* Content Scroll Area */}
                <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
                    <div className="mx-auto w-full max-w-[1680px]">
                    {/* "Viewing as … — Return" while an admin is switched into another user, on every page */}
                    <SwitchedUserBanner onSwitchBack={() => window.location.reload()} />
                    {children}
                    {/* signed in with a temporary password: must set their own before anything else */}
                    <ForcePasswordChange />
                    {/* location must stay on while signed in: reports it every few minutes, blocks the app while it is off */}
                    <LocationGuard />
                    {/* a document HR published with "Acknowledgement required" is asked for until it is acknowledged */}
                    <DocAckGate />
                    <FileViewerHost />
                    </div>
                </main>

            </div>
        </div>

    );
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return <CrumbsProvider><LayoutBody>{children}</LayoutBody></CrumbsProvider>;
}
