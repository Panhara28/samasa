"use client";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { useUrlState } from "@/hooks/use-url-state";

/** The value of `param` in the address right now. */
const liveParam = (param: string, fallback: string) =>
  typeof window === "undefined"
    ? fallback
    : (new URLSearchParams(window.location.search).get(param) ?? "");

/**
 * A search box kept in the address (`?q=`). It holds its own text: Next updates `useSearchParams`
 * in a transition, so a box that read the address back would drop keys typed quickly.
 */
export function UrlSearch({
  param = "q",
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & { param?: string }) {
  const url = useUrlState();
  const fromUrl = url.get(param);
  const [text, setText] = useState(fromUrl);
  const [seen, setSeen] = useState(fromUrl);
  // The address changed: show what it says now. While typing that is the text already shown; after
  // a saved view or Clear all it is the new value.
  if (fromUrl !== seen) {
    setSeen(fromUrl);
    const now = liveParam(param, fromUrl);
    if (now !== text) setText(now);
  }
  return (
    <Input
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        url.set({ [param]: e.target.value });
      }}
    />
  );
}
