import { Children, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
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
  compactMenu?: boolean;
  dashboardMenu?: boolean;
  menuFontSize?: number;
  menuMinWidth?: number;
  menuFontWeight?: number;
};

export default function PosDropdown({value,onChange,children,id,className,disabled,compactMenu,dashboardMenu,menuFontSize,menuMinWidth,menuFontWeight,...props}:Props) {
  const root = useRef<HTMLDivElement>(null);
  const [color,setColor] = useState("#065f46");
  const [menuWidth,setMenuWidth] = useState<number>();
  const [keyboardInput,setKeyboardInput] = useState(true);
  useEffect(()=>{
    if(!dashboardMenu) return;
    // Capture input modality even inside the portalled menu, before focus is restored.
    const pointer=()=>setKeyboardInput(false);
    const keyboard=(event:KeyboardEvent)=>{
      if(!["Shift","Control","Alt","Meta"].includes(event.key)) setKeyboardInput(true);
    };
    document.addEventListener("pointerdown",pointer,true);
    document.addEventListener("keydown",keyboard,true);
    return ()=>{
      document.removeEventListener("pointerdown",pointer,true);
      document.removeEventListener("keydown",keyboard,true);
    };
  },[dashboardMenu]);
  const options = Children.toArray(children).filter(isValidElement).map(node => {
    const p = node.props as OptionProps;
    return {value:String(p.value ?? p.children ?? ""),label:p.children,disabled:p.disabled};
  });
  const current = String(value ?? "");
  return <Box ref={root} data-keyboard-input={dashboardMenu ? keyboardInput : undefined} className={["pos-dropdown",className].filter(Boolean).join(" ")}
    sx={{display:"inline-flex",verticalAlign:"middle",minWidth:0,maxWidth:"100%",width:"auto",boxSizing:"border-box",padding:"0 !important",border:"0 !important",background:"transparent !important",boxShadow:"none !important",height:"auto !important",minHeight:40}}>
    <Select<string> value={current} disabled={disabled} displayEmpty id={id}
      inputProps={{"aria-label":props["aria-label"]}}
      onOpen={()=>{const el=root.current; if(el) {setColor(getComputedStyle(el).getPropertyValue("--pos-primary").trim() || "#065f46"); if(dashboardMenu) setMenuWidth(el.clientWidth);}}}
      onChange={e=>onChange({target:{value:e.target.value}})}
      renderValue={v=>options.find(o=>o.value===v)?.label ?? v}
      sx={{width:"100%",minWidth:0,height:"auto",minHeight:40,font:"inherit",border:"0 !important",boxShadow:"none !important",borderRadius:"10px",backgroundColor:"#fff",
        "& .MuiSelect-select":{padding:"8px 32px 8px 10px !important",minHeight:"40px !important",display:"flex",alignItems:"center",height:"auto !important",lineHeight:"1.5",border:"0 !important",borderRadius:"inherit",boxShadow:"none !important",boxSizing:"border-box",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
        "& .MuiOutlinedInput-notchedOutline":{borderColor:"#d1dce5",borderWidth:1},
        "&:hover .MuiOutlinedInput-notchedOutline, &.Mui-focused .MuiOutlinedInput-notchedOutline":{borderColor:"var(--pos-primary, #065f46)",borderWidth:1},
        "& .MuiSelect-icon":{color:"var(--pos-primary, #065f46)"}}}
      MenuProps={{slotProps:{paper:{sx:{
        borderRadius:dashboardMenu ? "7px" : "12px",
        mt:0.5,
        maxHeight:compactMenu ? "min(210px, 40dvh)" : 320,
        border:dashboardMenu ? "1px solid #788B9C" : "1px solid #dbe5df",
        boxShadow:dashboardMenu ? "0 3px 10px #14203318" : "0 8px 24px #14223820",
        scrollbarWidth:compactMenu ? "thin" : "none",
        ...(dashboardMenu && (menuWidth || menuMinWidth) ? {width:Math.max(menuWidth ?? 0,menuMinWidth ?? 0),boxSizing:"border-box"} : {}),
        "& .MuiMenu-list":{p:0.5},
        "& .MuiMenuItem-root":{
          minHeight:dashboardMenu ? 38 : compactMenu ? 34 : 42,
          borderRadius:dashboardMenu ? "5px" : "8px",
          gap:2,fontFamily:"var(--pos-ui-font, Arial, sans-serif)",fontSize:menuFontSize ?? "var(--pos-ui-control, 13px)",lineHeight:1.4,whiteSpace:"normal",
          ...(menuFontWeight !== undefined ? {fontWeight:menuFontWeight} : {}),
          ...(dashboardMenu ? {padding:"4px 10px",overflowWrap:"anywhere"} : {})
        },
        "& .MuiMenuItem-root.Mui-selected":{
          backgroundColor:dashboardMenu ? "#E3FAEB" : `color-mix(in srgb, ${color} 13%, white)`,
          color,fontWeight:600
        },
        "& .MuiMenuItem-root:hover, & .MuiMenuItem-root.Mui-selected:hover, & .MuiMenuItem-root.Mui-focusVisible":{
          backgroundColor:dashboardMenu ? "#F0FAF3" : `color-mix(in srgb, ${color} 9%, white)`
        },
        ...(dashboardMenu ? {
          "& .MuiMenuItem-root.Mui-selected:hover, & .MuiMenuItem-root.Mui-selected.Mui-focusVisible":{backgroundColor:"#D8F1E1"},
          "& .MuiMenuItem-root.Mui-focusVisible":{outline:`2px solid ${color}`,outlineOffset:"-2px"}
        } : {})
      }}}}}
    >
      {options.map((o,i)=><MenuItem key={i} value={o.value} disabled={o.disabled}>
        <Box component="span" sx={{flex:1,minWidth:0}}>{o.label}</Box>
        {current===o.value && <Box component="span" aria-hidden="true" sx={{color,fontWeight:700}}>✓</Box>}
      </MenuItem>)}
    </Select>
  </Box>;
}
