import { useEffect, useRef, useState } from "react";
import { Upload, ChevronDown } from "lucide-react";
import { Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@/components/ui";
import { Button, Label, NativeSelect, TextArea, TextInput, cn } from "@/peoplehub/ui";
import { PEOPLE } from "@/peoplehub/mocks/people";
import type { FormConfig } from "@/peoplehub/modules/types";
import { COUNTRY_LIST, COUNTRIES_CITIES, SPECIAL_LOCATIONS, parseLocation, formatLocation } from "@/peoplehub/data/countryCity";

const FETCH_REGISTRY: Record<string, { url: string; extract: (data: unknown) => string[] }> = {
  departments: {
    url: "/t2.0/authentificationUtilization/dept-mgmt/names",
    extract: (data: unknown) => {
      const depts = (data as any)?.response;
      return Array.isArray(depts) ? depts.map((d: any) => d.name as string).filter(Boolean).sort() : [];
    },
  },
  users: {
    url: "/api/users",
    extract: (data: unknown) => {
      const list = (data as any)?.response;
      return Array.isArray(list) ? list.map((u: any) => u.Name as string).filter(Boolean).sort() : [];
    },
  },
  "talent-users": {
    url: "/api/users?primaryDepartment=Talent+Acquisition",
    extract: (data: unknown) => {
      const list = (data as any)?.response;
      return Array.isArray(list) ? list.map((u: any) => u.Name as string).filter(Boolean).sort() : [];
    },
  },
};

function SearchableSelect({ id, name, options, defaultValue, placeholder, invalid, onValueChange }: {
  id: string; name: string; options: string[]; defaultValue?: string; placeholder?: string; invalid?: boolean; onValueChange?: () => void;
}) {
  const [query, setQuery] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(defaultValue ?? "");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(defaultValue ?? "");
    setSelected(defaultValue ?? "");
  }, [defaultValue]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = options.filter(o => o.toLowerCase().includes(query.toLowerCase()));

  function pick(o: string) {
    setSelected(o);
    setQuery(o);
    setOpen(false);
    onValueChange?.();
  }

  return (
    <div ref={ref} className="relative">
      <input type="hidden" name={name} value={selected} />
      <div className={cn("flex items-center border bg-white dark:bg-ink-700 rounded", invalid ? "border-rose-500" : "border-ink-300 dark:border-white/15")}>
        <input
          id={id}
          type="text"
          value={query}
          placeholder={placeholder ?? "Search…"}
          autoComplete="off"
          className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
          onChange={e => { setQuery(e.target.value); setSelected(""); setOpen(true); }}
          onFocus={() => setOpen(true)}
        />
        <ChevronDown className={cn("size-4 mr-2 text-ink-400 shrink-0 transition-transform", open && "rotate-180")} />
      </div>
      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded">
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-ink-400">No matches</p>
          ) : (
            filtered.map(o => (
              <button key={o} type="button" onMouseDown={() => pick(o)}
                className={cn("w-full text-left px-3 py-2 text-sm transition-colors", o === selected ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5")}>
                {o}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function ExperienceRange({ id, name, defaultValue, invalid }: {
  id: string; name: string; defaultValue?: string; invalid?: boolean;
}) {
  // Parse existing "2-5 years" or "5+ years" into min/max
  function parse(val: string): { min: string; max: string } {
    if (!val) return { min: "", max: "" };
    const rangeMatch = val.match(/^(\d+)\s*[-–]\s*(\d+)/);
    if (rangeMatch) return { min: rangeMatch[1], max: rangeMatch[2] };
    const plusMatch = val.match(/^(\d+)\s*\+/);
    if (plusMatch) return { min: plusMatch[1], max: "" };
    return { min: "", max: "" };
  }

  const parsed = parse(defaultValue ?? "");
  const [min, setMin] = useState(parsed.min);
  const [max, setMax] = useState(parsed.max);

  useEffect(() => {
    const p = parse(defaultValue ?? "");
    setMin(p.min);
    setMax(p.max);
  }, [defaultValue]);

  const combined = min ? (max ? `${min}-${max} years` : `${min}+ years`) : "";

  return (
    <div className="space-y-1.5">
      <input type="hidden" name={name} value={combined} />
      <div className="flex items-center gap-2">
        <div className="flex-1 space-y-1">
          <span className="text-xs text-ink-400">Min years</span>
          <TextInput
            id={id}
            type="number"
            value={min}
            min={0}
            placeholder="e.g. 2"
            aria-invalid={invalid}
            className={invalid ? "border-rose-500" : undefined}
            onChange={e => setMin(e.target.value)}
          />
        </div>
        <span className="mt-5 text-ink-400 select-none">–</span>
        <div className="flex-1 space-y-1">
          <span className="text-xs text-ink-400">Max years <span className="text-ink-300">(optional)</span></span>
          <TextInput
            type="number"
            value={max}
            min={0}
            placeholder="e.g. 5"
            onChange={e => setMax(e.target.value)}
          />
        </div>
      </div>
      {combined && <p className="text-xs text-ink-400">Will be saved as: <span className="font-medium text-ink-600 dark:text-ink-200">{combined}</span></p>}
    </div>
  );
}

function CountryCitySelect({ id, name, defaultValue, invalid, onValueChange }: {
  id: string; name: string; defaultValue?: string; invalid?: boolean; onValueChange?: () => void;
}) {
  const parsed = parseLocation(defaultValue ?? "");
  const [country, setCountry] = useState(parsed.country);
  const [city, setCity] = useState(parsed.city);
  const [countryQuery, setCountryQuery] = useState(parsed.country);
  const [cityQuery, setCityQuery] = useState(parsed.city);
  const [countryOpen, setCountryOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const countryRef = useRef<HTMLDivElement>(null);
  const cityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = parseLocation(defaultValue ?? "");
    setCountry(p.country); setCity(p.city);
    setCountryQuery(p.country); setCityQuery(p.city);
  }, [defaultValue]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (countryRef.current && !countryRef.current.contains(e.target as Node)) setCountryOpen(false);
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) setCityOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const isSpecial = SPECIAL_LOCATIONS.includes(country);
  const cityOptions = (!isSpecial && country && COUNTRIES_CITIES[country]) ? COUNTRIES_CITIES[country] : [];
  const filteredCountries = [...SPECIAL_LOCATIONS, ...COUNTRY_LIST].filter(c => c.toLowerCase().includes(countryQuery.toLowerCase()));
  const filteredCities = cityOptions.filter(c => c.toLowerCase().includes(cityQuery.toLowerCase()));

  function pickCountry(c: string) {
    setCountry(c); setCountryQuery(c);
    setCity(""); setCityQuery("");
    setCountryOpen(false);
    onValueChange?.();
  }

  function pickCity(c: string) {
    setCity(c); setCityQuery(c);
    setCityOpen(false);
    onValueChange?.();
  }

  const combined = formatLocation(country, city);

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={combined} />
      {/* Country / Work Type */}
      <div ref={countryRef} className="relative">
        <div className={cn("flex items-center border bg-white dark:bg-ink-700 rounded", invalid && !country ? "border-rose-500" : "border-ink-300 dark:border-white/15")}>
          <input id={id} type="text" value={countryQuery} placeholder="Search country…" autoComplete="off"
            className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
            onChange={e => { setCountryQuery(e.target.value); setCountry(""); setCity(""); setCityQuery(""); setCountryOpen(true); }}
            onFocus={() => setCountryOpen(true)} />
          <ChevronDown className={cn("size-4 mr-2 text-ink-400 shrink-0 transition-transform", countryOpen && "rotate-180")} />
        </div>
        {countryOpen && (
          <div className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded">
            {filteredCountries.length === 0 ? (
              <p className="px-3 py-2 text-xs text-ink-400">No matches</p>
            ) : (
              filteredCountries.map(c => (
                <button key={c} type="button" onMouseDown={() => pickCountry(c)}
                  className={cn("w-full text-left px-3 py-2 text-sm transition-colors", c === country ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5",
                    SPECIAL_LOCATIONS.includes(c) && "font-medium text-brand-600 dark:text-brand-400")}>
                  {c}
                </button>
              ))
            )}
          </div>
        )}
      </div>
      {/* City — only shown when a real country is selected */}
      {country && !isSpecial && (
        <div ref={cityRef} className="relative">
          <div className={cn("flex items-center border bg-white dark:bg-ink-700 rounded", invalid && !city ? "border-rose-500" : "border-ink-300 dark:border-white/15")}>
            <input type="text" value={cityQuery} placeholder="Search city…" autoComplete="off"
              className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
              onChange={e => { setCityQuery(e.target.value); setCity(""); setCityOpen(true); }}
              onFocus={() => setCityOpen(true)} />
            <ChevronDown className={cn("size-4 mr-2 text-ink-400 shrink-0 transition-transform", cityOpen && "rotate-180")} />
          </div>
          {cityOpen && (
            <div className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded">
              {filteredCities.length === 0 ? (
                <p className="px-3 py-2 text-xs text-ink-400">No cities found</p>
              ) : (
                filteredCities.map(c => (
                  <button key={c} type="button" onMouseDown={() => pickCity(c)}
                    className={cn("w-full text-left px-3 py-2 text-sm transition-colors", c === city ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5")}>
                    {c}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
      {combined && <p className="text-xs text-ink-500">→ <span className="font-medium text-ink-700 dark:text-ink-200">{combined}</span></p>}
    </div>
  );
}

export function FormDialog({ config, open, onOpenChange, onSubmit }: {
  config: FormConfig; open: boolean; onOpenChange: (o: boolean) => void; onSubmit: (values: Record<string, string | File>) => void;
}) {
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [dynamicOptions, setDynamicOptions] = useState<Record<string, string[]>>({});
  const [fileNames, setFileNames] = useState<Record<string, string>>({});
  // Controlled state for select/person fields — prevents browser auto-selecting the first option
  const [selectValues, setSelectValues] = useState<Record<string, string>>({});

  function clearErr(name: string) {
    setErrors(prev => {
      if (!prev[name]) return prev;
      const { [name]: _, ...rest } = prev;
      return rest;
    });
  }

  // Reset all state when dialog opens/closes
  useEffect(() => {
    if (open) {
      const init: Record<string, string> = {};
      for (const f of config.fields) {
        if (f.type === "select" || f.type === "person" || f.type === "location") init[f.name] = f.defaultValue ?? "";
      }
      setSelectValues(init);
      setErrors({});
      setFileNames({});
      setDynamicOptions({});
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const fieldsToFetch = config.fields.filter((f) => f.fetchOptions && FETCH_REGISTRY[f.fetchOptions]);
    if (!fieldsToFetch.length) return;
    const fetched: Record<string, string[]> = {};
    const token = (() => { try { return JSON.parse(localStorage.getItem("authUserLD") ?? "{}").token ?? ""; } catch { return ""; } })();
    Promise.all(
      fieldsToFetch.map(async (f) => {
        const reg = FETCH_REGISTRY[f.fetchOptions!]!;
        try {
          const res = await fetch(reg.url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
          if (res.ok) fetched[f.name] = reg.extract(await res.json());
        } catch { /* keep empty */ }
      })
    ).then(() => setDynamicOptions(fetched));
  }, [open, config.fields]);

  function handle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const values: Record<string, string | File> = {};
    const errs: Record<string, boolean> = {};
    for (const f of config.fields) {
      if (f.type === "select" || f.type === "person") {
        // Read from controlled state — FormData is unreliable for selects
        // because the browser can auto-select the first enabled option.
        values[f.name] = selectValues[f.name] ?? "";
      } else if (f.type === "location") {
        // CountryCitySelect writes the combined value to a hidden input — FormData captures it
        const v = data.get(f.name);
        values[f.name] = String(v ?? "").trim();
      } else if (f.type === "file") {
        const v = data.get(f.name);
        values[f.name] = v instanceof File && v.size > 0 ? v : "";
      } else {
        const v = data.get(f.name);
        values[f.name] = String(v ?? "").trim();
      }
      if (f.required && !values[f.name]) errs[f.name] = true;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit(values);
    onOpenChange(false);
    setFileNames({});
  }

  const formKey = config.fields.map(f => f.defaultValue ?? "").join("|");

  return (
    <Modal isOpen={open} onOpenChange={onOpenChange} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <form key={formKey} onSubmit={handle} noValidate className="flex max-h-[90dvh] flex-col"
          onChange={(e) => { const n = (e.target as HTMLInputElement).name; if (n) clearErr(n); }}>
          <ModalHeader className="flex flex-col gap-1 border-b border-ink-200 dark:border-white/10">
            <span className="text-lg font-black uppercase tracking-title">{config.title}</span>
            {config.description && <span className="text-sm font-normal text-ink-500">{config.description}</span>}
          </ModalHeader>
          <ModalBody className="grid gap-4 py-5 sm:grid-cols-2">
            {config.fields.map((f) => {
              const id = `f-${f.name}`;
              const invalid = errors[f.name];
              return (
                <div key={f.name} className={cn("space-y-1.5", (f.full || f.type === "textarea" || f.type === "file" || f.type === "experience-range" || f.type === "location") && "sm:col-span-2")}>
                  <Label htmlFor={id}>{f.label}{f.required && <span className="text-rose-600"> *</span>}</Label>
                  {f.type === "location" ? (
                    <CountryCitySelect id={id} name={f.name} defaultValue={f.defaultValue ?? ""} invalid={invalid} onValueChange={() => clearErr(f.name)} />
                  ) : f.type === "experience-range" ? (
                    <ExperienceRange id={id} name={f.name} defaultValue={f.defaultValue ?? ""} invalid={invalid} />
                  ) : f.type === "searchable-select" ? (
                    <SearchableSelect id={id} name={f.name} options={dynamicOptions[f.name] ?? f.options ?? []} defaultValue={f.defaultValue ?? ""} placeholder={f.placeholder} invalid={invalid} onValueChange={() => clearErr(f.name)} />
                  ) : f.type === "select" || f.type === "person" ? (
                    <NativeSelect id={id} name={f.name}
                      value={selectValues[f.name] ?? ""}
                      onChange={e => { setSelectValues(prev => ({ ...prev, [f.name]: e.target.value })); clearErr(f.name); }}
                      aria-invalid={invalid} className={invalid ? "border-rose-500" : undefined}>
                      <option value="" disabled>{f.placeholder ?? "Select…"}</option>
                      {(f.type === "person" ? PEOPLE.map((p) => p.name) : (dynamicOptions[f.name] ?? f.options ?? [])).map((o) => <option key={o}>{o}</option>)}
                    </NativeSelect>
                  ) : f.type === "textarea" ? (
                    <TextArea id={id} name={f.name} placeholder={f.placeholder} rows={3} aria-invalid={invalid} className={invalid ? "border-rose-500" : undefined} defaultValue={f.defaultValue ?? ""} />
                  ) : f.type === "file" ? (
                    <label htmlFor={id} className={cn("flex cursor-pointer flex-col items-center gap-1 border border-dashed px-4 py-6 text-center transition-colors", fileNames[f.name] ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-ink-300 bg-ink-50 hover:bg-ink-100 dark:border-white/15 dark:bg-white/[0.03]")}>
                      <Upload className={cn("size-5", fileNames[f.name] ? "text-brand-600" : "text-ink-500")} />
                      {fileNames[f.name] ? (
                        <span className="text-sm font-semibold text-brand-600 break-all">{fileNames[f.name]}</span>
                      ) : (
                        <span className="text-sm font-medium">Click to upload</span>
                      )}
                      <span className="text-xs text-ink-500">{f.hint ?? "PDF, JPG or PNG up to 5 MB"}</span>
                      <input id={id} name={f.name} type="file" className="sr-only"
                        accept={f.accept}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && f.accept) {
                            const ext = "." + file.name.split(".").pop()?.toLowerCase();
                            const allowed = f.accept.split(",").map(a => a.trim().toLowerCase());
                            if (!allowed.includes(ext)) {
                              e.target.value = "";
                              setFileNames(prev => ({ ...prev, [f.name]: "" }));
                              return;
                            }
                          }
                          setFileNames(prev => ({ ...prev, [f.name]: file?.name ?? "" }));
                        }} />
                    </label>
                  ) : (
                    <TextInput id={id} name={f.name} type={f.type} placeholder={f.placeholder} aria-invalid={invalid} min={f.type === "number" ? 0 : undefined} className={invalid ? "border-rose-500" : undefined} defaultValue={f.defaultValue ?? ""} />
                  )}
                  {invalid ? <p className="text-xs text-rose-600">{f.label} is required</p> : f.hint && f.type !== "file" && <p className="text-xs text-ink-500">{f.hint}</p>}
                </div>
              );
            })}
          </ModalBody>
          <ModalFooter className="border-t border-ink-200 dark:border-white/10">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">{config.submitLabel ?? "Submit"}</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
