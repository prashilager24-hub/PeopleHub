import { useEffect, useState } from "react";
import { appraisalApi } from "./api";

let known: Promise<boolean> | null = null;

/** May this person set a custom variable pay ("Variable pay override")? An EL or an Admin only; the server checks the same */
export function useCanOverride() {
    const [ok, setOk] = useState(false);
    useEffect(() => {
        known ??= appraisalApi.availability().then((a) => !!a.canOverride).catch(() => false);
        let live = true;
        known.then((v) => { if (live) setOk(v); });
        return () => { live = false; };
    }, []);
    return ok;
}
