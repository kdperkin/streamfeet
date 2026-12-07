// Streamfeet wordmark. Files live in public/brand/ (originals in docs/brand/).
export default function Logo({ small }: { small?: boolean }) {
  return (
    <picture>
      <source srcSet="/brand/streamfeet-logo.webp" type="image/webp" />
      <img src="/brand/streamfeet-logo.png" alt="Streamfeet" width={900} height={286}
        className={small ? "logo-sm" : "logo"} />
    </picture>
  );
}
