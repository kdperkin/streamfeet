/** Placeholder artwork until real (blurred) previews are uploaded. */
export function artBg(hue: number) {
  return `radial-gradient(circle at 30% 20%, hsl(${hue} 80% 70%), hsl(${(hue + 40) % 360} 70% 35%) 60%, hsl(${(hue + 80) % 360} 60% 12%))`;
}
export function Avatar({ name, hue, live, size, url }: { name: string; hue: number; live?: boolean; size?: number; url?: string | null }) {
  return (
    <div className={`avatar${live ? " live" : ""}`}
      style={{ background: url ? `center/cover url(${url})` : `hsl(${hue} 70% 55%)`, ...(size ? { width: size, height: size } : {}) }}>
      {!url && name.slice(0, 1).toUpperCase()}
    </div>
  );
}
