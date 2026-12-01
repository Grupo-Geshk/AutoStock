// Campo de montos: deja escribir el punto decimal ("4." mientras se escribe
// "4.50"), acepta coma como punto y al salir completa "4." como "4.0".
// Guarda el texto mientras se edita y avisa el número con onChange(number).
import { useEffect, useRef, useState } from "react";

const clean = (t) => {
  let s = String(t).replace(",", ".").replace(/[^\d.]/g, "");
  const dot = s.indexOf(".");
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, "");
  return s;
};

export default function DecimalInput({ value, onChange, onBlur, ...props }) {
  const [text, setText] = useState(value == null || value === "" ? "" : String(value));
  const editing = useRef(false);

  // Si el valor cambia desde afuera (no mientras se escribe), se refleja
  useEffect(() => {
    if (!editing.current) setText(value == null || value === "" ? "" : String(value));
  }, [value]);

  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...props}
      value={text}
      onFocus={(e) => {
        editing.current = true;
        props.onFocus?.(e);
      }}
      onChange={(e) => {
        const t = clean(e.target.value);
        setText(t);
        onChange(t === "" || t === "." ? 0 : parseFloat(t));
      }}
      onBlur={(e) => {
        editing.current = false;
        let t = text;
        if (t === ".") t = "";
        else if (t.endsWith(".")) t = `${t}0`;
        else if (t.startsWith(".")) t = `0${t}`;
        setText(t);
        onBlur?.(e);
      }}
    />
  );
}
