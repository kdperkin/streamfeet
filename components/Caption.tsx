import Link from "next/link";
import { cleanTag } from "@/lib/tags";

/** Text where #hashtags open that hashtag, and @names open the profile. Only creators who are really tagged become links. */
export default function Caption({ text, mentions = [] }: { text: string; mentions?: string[] }) {
  return <>{text.split(/([#@][A-Za-z0-9_]+)/g).map((part, i) => {
    const tag = part[0] === "#" ? cleanTag(part) : null;
    if (tag) return <Link key={i} href={`/tag/${tag}`} className="hash">{part}</Link>;
    const name = part[0] === "@" ? part.slice(1).toLowerCase() : "";
    return name && mentions.includes(name) ? <Link key={i} href={`/u/${name}`} className="hash">{part}</Link> : part;
  })}</>;
}
