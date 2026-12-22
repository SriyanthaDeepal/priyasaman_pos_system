import { useState } from "react";
import PosDropdown from "../../components/common/PosDropdown";
import { PLU_RANGES, pluRange } from "./pluTemplate";
import { productText } from "./productTranslations";
import "./ProductCategorySelector.css";

export const groups = [
  { id: "groceries", en: "Groceries & cooking ingredients", si: "ආහාර හා ආහාර පිසීමේ ද්‍රව්‍ය", start: 1, end: 1999 },
  { id: "dried", en: "Dried & processed foods", si: "වියළි හා සැකසූ ආහාර", start: 2000, end: 2999 },
  { id: "produce", en: "Fresh produce", si: "එළවළු හා පලතුරු", start: 3000, end: 3999 },
  { id: "meat", en: "Meat, seafood & dairy", si: "මස්, මාළු හා කිරි නිෂ්පාදන", start: 4000, end: 4999 },
  { id: "bakery", en: "Bakery, beverages & snacks", si: "බේකරි, පාන හා රසකැවිලි", start: 5000, end: 5999 },
  { id: "care", en: "Personal care & health", si: "පුද්ගලික හා සෞඛ්‍ය සත්කාර", start: 6000, end: 6999 },
  { id: "cleaning", en: "Cleaning & packaging", si: "පිරිසිදු කිරීම හා ඇසුරුම්", start: 7000, end: 7999 },
  { id: "books", en: "Books & stationery", si: "පොත් හා ලිපි ද්‍රව්‍ය", start: 8000, end: 8999 },
  { id: "general", en: "General merchandise", si: "අනෙකුත් භාණ්ඩ", start: 9000, end: 9999 },
] as const;
type GroupId = typeof groups[number]["id"];
const legacyGroups: Record<string, GroupId> = {
  groceries: "groceries", vegetables: "produce", fruits: "produce",
  beverages: "bakery", snacks: "bakery", "personal care": "care",
  household: "general", others: "general",
};

export function groupFor(category: string): GroupId | "" {
  if (!category.trim()) return "";
  const range = pluRange(category);
  if (range) return groups.find(group => range.start >= group.start && range.end <= group.end)?.id ?? "general";
  return legacyGroups[category.trim().toLowerCase()] ?? "general";
}

type Props = {
  value: string;
  onChange: (category: string) => void;
  categories: readonly string[];
  language: "EN" | "SI";
  id?: string;
  dashboardMenu?: boolean;
};

export default function ProductCategorySelector({ value, onChange, categories, language, dashboardMenu, id = "product-category" }: Props) {
  // The chosen parent is only a UI aid; persist the existing leaf category.
  // When editing an existing record, derive its parent from its saved leaf.
  const [pendingGroup, setPendingGroup] = useState<GroupId | "">("");
  const group = value ? groupFor(value) : pendingGroup;
  const t = (text: string) => productText(language, text);
  const si = language === "SI";
  const choices = [...new Set([
    ...PLU_RANGES.filter(range => groupFor(range.name) === group).map(range => range.name),
    ...categories.filter(category => category && !pluRange(category) && groupFor(category) === group),
    ...(value && groupFor(value) === group ? [value] : []),
  ])];
  return <div className="product-category-selector">
    <label htmlFor={id}>{si ? "ප්‍රධාන කාණ්ඩය *" : "Main category *"}
      <PosDropdown dashboardMenu={dashboardMenu} menuFontSize={dashboardMenu?(si?14:13):undefined} menuFontWeight={dashboardMenu&&!si?600:undefined} id={id} aria-label={si ? "ප්‍රධාන කාණ්ඩය" : "Main category"} value={group}
        onChange={event => {
          const next = groups.find(item => item.id === event.target.value)?.id ?? "";
          if (next === group) return;
          setPendingGroup(next);
          onChange("");
        }}>
        <option value="" disabled>{si ? "ප්‍රධාන කාණ්ඩයක් තෝරන්න" : "Select a main category"}</option>
        {groups.map(item => <option key={item.id} value={item.id}>{si ? item.si : item.en}</option>)}
      </PosDropdown>
    </label>
    <label htmlFor={id + "-subcategory"}>{si ? "උප කාණ්ඩය *" : "Subcategory *"}
      <PosDropdown dashboardMenu={dashboardMenu} menuFontSize={dashboardMenu?(si?14:13):undefined} menuFontWeight={dashboardMenu&&!si?600:undefined} id={id + "-subcategory"} aria-label={si ? "උප කාණ්ඩය" : "Subcategory"} value={value} disabled={!group}
        onChange={event => { if (group) onChange(event.target.value); }}>
        <option value="" disabled>{si ? "උප කාණ්ඩයක් තෝරන්න" : "Select a subcategory"}</option>
        {choices.map(category => <option key={category} value={category}>{t(category)}</option>)}
      </PosDropdown>
    </label>
  </div>;
}
