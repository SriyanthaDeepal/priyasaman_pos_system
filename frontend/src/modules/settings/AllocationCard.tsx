import { Add, Close } from "@mui/icons-material";
import { useState, type ReactNode } from "react";
import PosDropdown from "../../components/common/PosDropdown";

export type AllocationItem = { id: string; name: string; subtitle?: string; highlighted?: boolean; protected?: boolean; actionLabel?: string; actionIcon?: ReactNode; onSelect?: () => void; selectLabel?: string };
type Props = {
  title: string; icon: ReactNode; items: AllocationItem[]; options?: {id:string; name:string}[];
  placeholder?: string; listLabel: string; countLabel: string; emptyLabel: string;
  addLabel: string; actionLabel: string; removeLabel: string; disabled?: boolean;
  className?: string; before?: ReactNode; helper?: ReactNode; footer?: ReactNode;
  onAdd?: (id:string)=>void; onRemove?: (id:string)=>void;
};
export default function AllocationCard({title,icon,items,options,placeholder,listLabel,countLabel,emptyLabel,addLabel,actionLabel,removeLabel,disabled,className,before,helper,footer,onAdd,onRemove}:Props) {
  const [choice,setChoice] = useState("");
  const available = (options ?? []).filter(option => !items.some(item => item.id === option.id));
  const validChoice = available.some(option => option.id === choice) ? choice : "";
  return <section className={"st-profile-card st-allocation-card " + (className ?? "")}>
    <h3>{icon}{title}<small className="st-allocation-count">{items.length} {countLabel}</small></h3>
    <div className="st-profile-fields st-allocation-body">
      {before}
      {options && onAdd && <div className="st-allocation-add">
        <PosDropdown compactMenu aria-label={placeholder} value={validChoice} disabled={disabled || !available.length} onChange={event=>setChoice(event.target.value)}>
          <option value="">{placeholder}</option>
          {available.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
        </PosDropdown>
        <button type="button" className="st-reset" disabled={disabled || !validChoice} onClick={()=>{onAdd(validChoice);setChoice("");}}><Add fontSize="small"/>{addLabel}</button>
      </div>}
      <div className="st-allocation-list-header"><strong>{listLabel}</strong><span>{actionLabel}</span></div>
      <div className="st-allocation-list">
        {items.length ? items.map(item=><div className={"st-allocation-item" + (item.highlighted?" highlighted":"")} key={item.id}>
          <span className="st-allocation-icon">{icon}</span>
          {item.onSelect ? <button type="button" className="st-allocation-text st-allocation-select-default" disabled={disabled} aria-label={item.selectLabel} title={item.selectLabel} onClick={item.onSelect}><strong>{item.name}</strong>{item.subtitle && <small>{item.subtitle}</small>}</button> : <div className="st-allocation-text"><strong>{item.name}</strong>{item.subtitle && <small>{item.subtitle}</small>}</div>}
          {onRemove && <button type="button" className="st-reset st-allocation-remove" disabled={disabled || item.protected} aria-label={item.actionLabel ?? removeLabel} title={item.actionLabel ?? removeLabel} onClick={()=>onRemove(item.id)}>{item.actionIcon ?? <Close fontSize="small"/>}</button>}
        </div>) : <p className="st-warehouse-allocation-empty">{emptyLabel}</p>}
      </div>
      {footer}
      {helper && <small className="st-allocation-helper">{helper}</small>}
    </div>
  </section>;
}
