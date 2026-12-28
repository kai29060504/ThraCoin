"use client";

import { useRef, type ComponentProps } from "react";

const button =
  "absolute inset-y-1 grid w-8 place-items-center rounded-lg bg-stone-100 text-lg leading-none text-stone-700 transition hover:bg-stone-200";

/** Whole numbers only: minus signs, decimals and exponents cannot be typed. */
export function NumberInput({ className = "", ...props }: ComponentProps<"input">) {
  const input = useRef<HTMLInputElement>(null);
  function step(up: boolean) {
    const field = input.current!;
    if (up) field.stepUp();
    else field.stepDown();
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  // The margin belongs to the box around the field and its buttons.
  const margin = className.match(/\bmt-\S+/)?.[0] ?? "";
  return (
    <span className={`relative inline-block ${margin} ${className.includes("w-full") ? "w-full" : ""}`}>
      <input
        ref={input}
        min={1}
        step={1}
        inputMode="numeric"
        onKeyDown={(event) => {
          if (["-", "+", ".", ",", "e", "E"].includes(event.key)) event.preventDefault();
        }}
        {...props}
        className={`${className.replace(margin, "")} px-10! text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
        type="number"
      />
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => step(false)} className={`${button} left-1`}>−</button>
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => step(true)} className={`${button} right-1`}>+</button>
    </span>
  );
}
