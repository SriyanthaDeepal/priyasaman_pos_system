import { Children, isValidElement, useRef, useState, type ReactNode } from "react";
import { Select, MenuItem, Box } from "@mui/material";

type OptionProps = { value?: string | number; disabled?: boolean; children?: ReactNode };
type Props = {
  value: string | number;
  onChange: (event: { target: { value: string } }) => void;
  children?: ReactNode;
  id?: string;
  "aria-label"?: string;
  className?: string;
  disabled?: boolean;
};

export default function PosDropdown({value,onChange,children,id,className,disabled,...props}:Props) {
  const root = useRef<HTMLDivElement>(null);
  const [color,setColor] = useState("#065f46");
  const options = Children.toArray(children).filter(isValidElement).map(node => {
    const p = node.props as OptionProps;
    return {value:String(p.value ?? p.children ?? ""),label:p.children,disabled:p.disabled};
  });
  const current = String(value ?? "");
  return <Box ref={root} className={["pos-dropdown",className].filter(Boolean).join(" ")}
    sx={{display:"inline-flex",verticalAlign:"middle",minWidth:0,maxWidth:"100%",width:"auto"}}>
    <Select<string> value={current} disabled={disabled} displayEmpty id={id}
      inputProps={{"aria-label":props["aria-label"]}}
      onOpen={()=>{const el=root.current; if(el) setColor(getComputedStyle(el).getPropertyValue("--pos-primary").trim() || "#065f46");}}
      onChange={e=>onChange({target:{value:e.target.value}})}
      renderValue={v=>options.find(o=>o.value===v)?.label ?? v}
      sx={{width:"100%",minWidth:0,height:"100%",font:"inherit",borderRadius:"10px",backgroundColor:"#fff",
        "& .MuiSelect-select":{padding:"0 32px 0 10px",minHeight:"0 !important",display:"flex",alignItems:"center",height:"100%",boxSizing:"border-box",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
        "& .MuiOutlinedInput-notchedOutline":{borderColor:"#d1dce5"},
        "&:hover .MuiOutlinedInput-notchedOutline, &.Mui-focused .MuiOutlinedInput-notchedOutline":{borderColor:"var(--pos-primary, #065f46)"},
        "& .MuiSelect-icon":{color:"var(--pos-primary, #065f46)"}}}
      MenuProps={{slotProps:{paper:{sx:{borderRadius:"12px",mt:0.5,maxHeight:320,border:"1px solid #dbe5df",boxShadow:"0 8px 24px #14223820",scrollbarWidth:"none","&::-webkit-scrollbar":{display:"none"},"& .MuiMenu-list":{p:0.5},"& .MuiMenuItem-root":{minHeight:42,borderRadius:"8px",gap:2,fontSize:14,whiteSpace:"normal"},"& .MuiMenuItem-root.Mui-selected":{backgroundColor:`color-mix(in srgb, ${color} 13%, white)`,color,fontWeight:600},"& .MuiMenuItem-root:hover, & .MuiMenuItem-root.Mui-selected:hover, & .MuiMenuItem-root.Mui-focusVisible":{backgroundColor:`color-mix(in srgb, ${color} 9%, white)`}}}}}}
    >
      {options.map((o,i)=><MenuItem key={i} value={o.value} disabled={o.disabled}>
        <Box component="span" sx={{flex:1,minWidth:0}}>{o.label}</Box>
        {current===o.value && <Box component="span" aria-hidden="true" sx={{color,fontWeight:700}}>✓</Box>}
      </MenuItem>)}
    </Select>
  </Box>;
}
