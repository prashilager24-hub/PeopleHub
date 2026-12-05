import { Download, FileImage, Palette, Send, Upload } from "lucide-react";
import { cycle, PEOPLE } from "@/peoplehub/mocks/people";
import type { ModuleConfig } from "@/peoplehub/modules/types";

/* People Hub modules added after the blueprint: Brand Kit (the Idea Box is a real module now: views/ideabox) (sample data, same screen format as the rest). */

export const engagement: Record<string, ModuleConfig> = {
  "brand-kit": {
    eyebrow: "Brand Kit",
    title: "Brand Kit",
    description: "Approved logos, colours, fonts and templates in one place, so every deck, post and document looks like TapMind.",
    employee: { title: "Brand Kit", description: "Download approved logos, templates and guidelines. Ask the brand team if you need something new.", scope: "all" },
    approvals: true,
    stats: [
      { label: "Brand assets", value: "48", hint: "logos, templates, icons", icon: Palette },
      { label: "Downloads (Nov)", value: "612", delta: "+22%", trend: "up", icon: Download },
      { label: "Templates", value: "14", hint: "decks, docs, social", icon: FileImage },
      { label: "Open requests", value: "3", hint: "new asset requests", icon: Send },
    ],
    actions: [
      { label: "Download full kit", icon: Download, toast: "Brand kit (.zip) download started" },
      {
        label: "Upload asset",
        icon: Upload,
        role: "admin",
        form: {
          title: "Upload brand asset",
          submitLabel: "Publish",
          status: "Published",
          success: "Asset published to the brand kit",
          fields: [
            { name: "name", label: "Asset name", type: "text", required: true, full: true },
            { name: "type", label: "Type", type: "select", options: ["Logo", "Colour palette", "Font", "Template", "Icon set", "Guideline"], required: true },
            { name: "format", label: "Format", type: "select", options: ["SVG", "PNG", "PDF", "PPTX", "DOCX", "Figma", "ZIP"], required: true },
            { name: "file", label: "File", type: "file", hint: "SVG, PNG, PDF, PPTX or ZIP up to 50 MB" },
          ],
        },
      },
      {
        label: "Request an asset",
        icon: Send,
        role: "employee",
        form: {
          title: "Request a brand asset",
          description: "Tell the brand team what you need and by when.",
          submitLabel: "Send request",
          status: "Requested",
          success: "Request sent to the brand team",
          fields: [
            { name: "name", label: "What do you need?", type: "text", required: true, full: true, placeholder: "e.g. Event banner 3x6 ft" },
            { name: "type", label: "Type", type: "select", options: ["Logo", "Template", "Icon set", "Banner / print", "Social post"], required: true },
            { name: "format", label: "Format", type: "select", options: ["SVG", "PNG", "PDF", "PPTX"], required: true },
          ],
        },
      },
    ],
    aside: {
      title: "Brand colours",
      items: [
        { label: "TapMind Orange", value: "#FF6A1F", hint: "Primary: buttons, highlights", tone: "brand", pct: 100 },
        { label: "Ink Black", value: "#0B0B0B", hint: "Text, dark surfaces" },
        { label: "Signal Orange", value: "#FE5500", hint: "Logo gradient start" },
        { label: "Font", value: "Poppins", hint: "All weights 400–900" },
      ],
    },
    table: {
      title: "Assets",
      tabsOn: "type",
      columns: [
        { key: "name", label: "Asset" },
        { key: "type", label: "Type" },
        { key: "format", label: "Format", minor: true },
        { key: "owner", label: "Owner", type: "person", minor: true },
        { key: "updated", label: "Updated", type: "date", minor: true },
        { key: "status", label: "Status", type: "status" },
      ],
      rows: [
        ["People Hub logo (on dark)", "Logo", "SVG", "Published"],
        ["TapMind logo (full colour)", "Logo", "SVG", "Published"],
        ["TapMind icon", "Logo", "PNG", "Published"],
        ["Brand colour palette", "Colour palette", "PDF", "Published"],
        ["Poppins font family", "Font", "ZIP", "Published"],
        ["Company deck template", "Template", "PPTX", "Published"],
        ["Letterhead", "Template", "DOCX", "Published"],
        ["Social post templates", "Template", "Figma", "Published"],
        ["Product icon set", "Icon set", "SVG", "Published"],
        ["Brand guidelines 2026", "Guideline", "PDF", "Published"],
        ["Event banner 3x6 ft", "Template", "PDF", "Requested"],
      ].map(([name, type, format, status], i) => ({
        id: `BRD-${201 + i}`,
        name, type, format, status,
        owner: cycle([PEOPLE[7], PEOPLE[3], PEOPLE[19]], i),
        updated: cycle(["18 Nov 2026", "02 Oct 2026", "02 Oct 2026", "14 Aug 2026", "14 Aug 2026", "05 Nov 2026", "21 Sep 2026", "11 Nov 2026", "30 Oct 2026", "01 Apr 2026", "24 Nov 2026"], i),
      })),
    },
  },
};
