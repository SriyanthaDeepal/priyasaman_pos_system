/**
 * Placeholder hints are hidden by global CSS while focused. For actual numeric
 * zero defaults, select the value so the first typed digit replaces it.
 * Do not mutate controlled values on focus: zero may be a valid saved amount.
 * Document delegation also covers MUI portals and dynamically mounted forms.
 */
export function installInputFocusBehavior(){
  const numericZero=(target:EventTarget|null):target is HTMLInputElement=>{
    if(!(target instanceof HTMLInputElement)||target.disabled||target.readOnly)return false;
    if(!["text","tel","search"].includes(target.type))return false;
    if(!["numeric","decimal"].includes(target.inputMode)&&!target.hasAttribute("data-numeric-input"))return false;
    return /^0+(?:\.0+)?$/.test(target.value.trim());
  };
  let fresh:HTMLInputElement|null=null;
  const focus=(event:FocusEvent)=>{
    fresh=null;
    if(numericZero(event.target)){fresh=event.target;fresh.select();}
  };
  const release=(event:MouseEvent)=>{
    if(fresh&&event.target===fresh&&document.activeElement===fresh&&numericZero(fresh)){
      fresh.select();
    }
    fresh=null;
  };
  const reset=()=>{fresh=null;};
  document.addEventListener("focusin",focus);
  document.addEventListener("mouseup",release);
  document.addEventListener("focusout",reset);
  document.addEventListener("keydown",reset);
}
