import { useState } from "react";
import type { RefObject } from "react";
import { BackspaceOutlined, Close } from "@mui/icons-material";
import { Box, Button, IconButton } from "@mui/material";
import "./SinhalaTouchKeyboard.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
};

const consonants = [
  "ස","න","ද","ඩ","ප","ඵ","ධ","ඪ","ෂ","ශ",
  "ක","ග","ත","බ","ම","ඛ","ඝ","ථ","භ","ඞ",
  "ර","ල","ව","හ","ය","ළ","ඹ","ඳ","ඟ","ඬ",
  "ට","ච","ජ","ණ","ඤ","ඨ","ඡ","ඣ","ඥ","ෆ",
];
const vowels = ["අ","ආ","ඇ","ඈ","ඉ","ඊ","උ","ඌ","එ","ඒ","ඔ","ඕ","ඓ","ඖ","ඍ","ඎ","ඏ","ඐ"];
const commonForms = ["","්","ා","ැ","ෑ","ි","ී","ු","ූ","ෙ","ේ","ො","ෝ","ං"];
const otherForms = ["ෛ","ෞ","ෘ","ෲ","ෟ","ෳ","ඃ"];
const joinedForms = ["","්‍ර","්‍ය","්‍ව"];
const englishRows = ["qwertyuiop","asdfghjkl","zxcvbnm"];
const numberKeys = ["1","2","3","4","5","6","7","8","9","0",".","-","/","(",")",",",":"];

export default function SinhalaTouchKeyboard({ value, onChange, onClose, inputRef }: Props) {
  const [mode, setMode] = useState<"si" | "en" | "num">("si");
  const [selected, setSelected] = useState<string>("ස");
  const [joined, setJoined] = useState("");
  const [shift, setShift] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const getSelection = () => {
    const input = inputRef.current;
    return {
      start: input?.selectionStart ?? value.length,
      end: input?.selectionEnd ?? value.length,
    };
  };

  const restoreCursor = (position: number) => {
    requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.setSelectionRange(position, position);
    });
  };

  const insert = (character: string) => {
    const { start, end } = getSelection();
    onChange(value.slice(0, start) + character + value.slice(end));
    restoreCursor(start + character.length);
  };

  const backspace = () => {
    const { start, end } = getSelection();
    let from = start;
    if (start === end && start > 0) {
      const before = value.slice(0, start);
      // Segment by visible grapheme to avoid deleting only a Sinhala vowel sign.
      if (typeof Intl.Segmenter !== "undefined") {
        const segments = [...new Intl.Segmenter("si", { granularity: "grapheme" }).segment(before)];
        from = segments.at(-1)?.index ?? start - 1;
      } else {
        const clusters = before.match(/(?:[^\p{M}]\p{M}*)|(?:\p{M}+)/gu) ?? [];
        from = start - (clusters.at(-1)?.length ?? 1);
      }
    }
    onChange(value.slice(0, from) + value.slice(end));
    restoreCursor(from);
  };

  const key = (label: string, action: () => void, active = false, selectable = false) => (
    <button type="button" key={label} className={`stk-key${active ? " stk-key-active" : ""}`}
      aria-pressed={selectable ? active : undefined}
      onPointerDown={event => event.preventDefault()} onClick={action}>{label}</button>
  );
  const base = selected + joined;
  const renderForms = (forms: string[]) => forms.map(form =>
    key(base + form, () => insert(base + form))
  );

  return (
    <section className="stk-panel" aria-label="Sinhala touch keyboard">
      <Box className="stk-heading">
        <span>{mode === "si" ? "සිංහල යතුරු පුවරුව" : mode === "en" ? "English keyboard" : "අංක යතුරු පුවරුව"}</span>
        <IconButton className="stk-close" aria-label="Close keyboard" size="small" onClick={onClose}><Close /></IconButton>
      </Box>
      <Box className="stk-body">
        {mode === "si" && (
          <Box className="stk-sinhala-layout">
            <Box className="stk-left-pane">
              <div className="stk-label">1. අකුර තෝරන්න</div>
              <Box className="stk-letter-grid">
                {consonants.map(c => key(c, () => { setSelected(c); setJoined(""); }, selected === c, true))}
              </Box>
              <div className="stk-label stk-section-label">ස්වර අකුරු</div>
              <Box className="stk-vowel-grid">
                {vowels.map(v => key(v, () => insert(v)))}
              </Box>
            </Box>
            <Box className="stk-right-pane">
              <div className="stk-variant-heading"><span>2. අක්ෂර රූපය තෝරන්න</span><strong>{base}</strong></div>
              <Box className="stk-form-grid">{renderForms(commonForms)}</Box>
              <div className="stk-label stk-section-label">අනෙකුත් අක්ෂර රූප</div>
              <Box className="stk-form-grid">{renderForms(otherForms)}</Box>
              <div className="stk-label stk-section-label">බැඳි අකුරු</div>
              <Box className="stk-joined-grid">
                {joinedForms.map(j => key(selected + j, () => setJoined(j), joined === j, true))}
              </Box>
            </Box>
          </Box>
        )}
        {mode === "en" && (
          <Box className="stk-english">{englishRows.map(row => (
            <Box className="stk-grid" key={row}>{[...row].map(letter => key(shift ? letter.toUpperCase() : letter, () => { insert(shift ? letter.toUpperCase() : letter); setShift(false); }))}</Box>
          ))}
          <Button className="stk-neutral" variant="outlined" aria-pressed={shift} onPointerDown={event => event.preventDefault()} onClick={() => setShift(v => !v)}>Shift {shift ? "On" : "Off"}</Button>
          </Box>
        )}
        {mode === "num" && <Box className="stk-grid">{numberKeys.map(k => key(k, () => insert(k)))}</Box>}
      </Box>
      {confirmClear && <Box className="stk-confirm" role="group" aria-label="Confirm clear">
        <span>සියලු අකුරු මකන්නද?</span>
        <Button variant="outlined" onPointerDown={event => event.preventDefault()} onClick={() => setConfirmClear(false)}>එපා</Button>
        <Button color="error" variant="outlined" onPointerDown={event => event.preventDefault()} onClick={() => { onChange(""); restoreCursor(0); setConfirmClear(false); }}>මකන්න</Button>
      </Box>}
      <Box className="stk-footer">
        <Box className="stk-controls">
          <Button className="stk-neutral stk-space" variant="outlined" onPointerDown={event => event.preventDefault()} onClick={() => insert(" ")}>හිස්තැන / Space</Button>
          <Button className="stk-delete" variant="outlined" startIcon={<BackspaceOutlined />} onPointerDown={event => event.preventDefault()} onClick={backspace}>මකන්න</Button>
          <Button className="stk-clear" variant="outlined" onPointerDown={event => event.preventDefault()} onClick={() => setConfirmClear(true)}>සියල්ල මකන්න</Button>
          <Button className="stk-done" variant="contained" onClick={onClose}>✓ හරි / Done</Button>
        </Box>
        <Box className="stk-modes">
          {(["si", "en", "num"] as const).map(m => <Button key={m} className={mode === m ? "stk-mode-active" : "stk-neutral"} aria-pressed={mode === m} variant={mode === m ? "contained" : "outlined"} onPointerDown={event => event.preventDefault()} onClick={() => { setMode(m); setShift(false); }}>{m === "si" ? "සිංහල" : m === "en" ? "English" : "123"}</Button>)}
        </Box>
      </Box>
    </section>
  );
}
