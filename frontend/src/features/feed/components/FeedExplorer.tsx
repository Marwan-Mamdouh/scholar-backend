"use client";

import { useState } from "react";
import { Building2, ExternalLink, Repeat2, UserRound, Users } from "lucide-react";
import { Input } from "@/src/components/ui/InputField/Input";
import type { FeedAuthor, FeedPost } from "../feed.type";
import LinkedInEmbed from "./LinkedInEmbed";

const PAGE = 8;

type KindFilter = "all" | "in" | "company";

// Fixed locale + UTC so server and client render the same string (no hydration mismatch).
const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (unix: number | null) => (unix ? dateFmt.format(unix * 1000) : "");

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

const Avatar = ({ author, size = "md" }: { author: Pick<FeedAuthor, "name" | "kind">; size?: "sm" | "md" }) => (
  <span
    aria-hidden
    className={`flex shrink-0 items-center justify-center font-main font-semibold tracking-normal ${
      size === "sm" ? "size-7 text-[0.65rem]" : "size-10 text-sm"
    } ${
      author.kind === "company"
        ? "rounded-lg bg-primary-500/30 text-primary-100"
        : "rounded-full bg-accent-600/35 text-accent-100"
    }`}
  >
    {initials(author.name)}
  </span>
);

const KIND_TABS: { id: KindFilter; label: string; icon: typeof Users }[] = [
  { id: "all", label: "Everyone", icon: Users },
  { id: "in", label: "People", icon: UserRound },
  { id: "company", label: "Companies", icon: Building2 },
];

interface FeedExplorerProps {
  posts: FeedPost[];
  authors: FeedAuthor[];
}

const FeedExplorer = ({ posts, authors }: FeedExplorerProps) => {
  const [kind, setKind] = useState<KindFilter>("all");
  const [author, setAuthor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const term = search.trim().toLowerCase();
  const visibleAuthors = authors.filter(
    (a) => (kind === "all" || a.kind === kind) && (!term || a.name.toLowerCase().includes(term)),
  );
  const visibleIds = new Set(visibleAuthors.map((a) => a.id));
  const shown = posts.filter((p) => (author ? p.author_id === author : visibleIds.has(p.author_id)));
  const activeAuthor = authors.find((a) => a.id === author);

  const pick = (id: string | null) => {
    setAuthor(author === id ? null : id);
    setLimit(PAGE);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_1fr] lg:gap-10">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:self-start">
        <div className="flex gap-1 rounded-full border border-neutral-600 bg-neutral-800/40 p-1" role="tablist" aria-label="Source type">
          {KIND_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={kind === id}
              onClick={() => {
                setKind(id);
                setAuthor(null);
                setLimit(PAGE);
              }}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1.5 font-main text-xs tracking-normal transition-colors ${
                kind === id ? "bg-accent-400/20 text-accent-100" : "text-neutral-100 hover:text-neutral-50"
              }`}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        <Input
          id="feed-author-search"
          type="search"
          size="sm"
          placeholder="Find an author"
          aria-label="Find an author"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setAuthor(null);
            setLimit(PAGE);
          }}
        />

        <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-y-auto lg:pr-1" aria-label="Authors">
          {visibleAuthors.map((a) => {
            const active = author === a.id;
            return (
              <li key={a.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => pick(a.id)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "border-accent-300 bg-accent-400/15"
                      : "border-neutral-700 bg-neutral-800/30 hover:border-neutral-500 lg:border-transparent lg:bg-transparent lg:hover:bg-neutral-800/50"
                  }`}
                >
                  <Avatar author={a} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-main text-sm tracking-normal ${active ? "text-neutral-50" : "text-neutral-100"}`}>
                      {a.name}
                    </span>
                  </span>
                  <span className="font-main text-xs text-neutral-200 tabular-nums">{a.count}</span>
                </button>
              </li>
            );
          })}
          {visibleAuthors.length === 0 && (
            <li className="px-2 font-secondary text-sm text-neutral-200">No authors match.</li>
          )}
        </ul>
      </aside>

      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-neutral-200" aria-live="polite">
            {activeAuthor ? (
              <>
                Posts by <span className="font-semibold text-neutral-50">{activeAuthor.name}</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-neutral-50 tabular-nums">{shown.length}</span> recent posts from{" "}
                <span className="tabular-nums">{visibleAuthors.length}</span> sources
              </>
            )}
          </p>
          {activeAuthor && (
            <div className="flex items-center gap-4">
              <a
                href={activeAuthor.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 font-main text-sm text-accent-300 hover:text-accent-200"
              >
                Follow on LinkedIn <ExternalLink className="size-3.5" />
              </a>
              <button type="button" onClick={() => pick(null)} className="cursor-pointer font-main text-sm text-neutral-200 hover:text-neutral-50">
                Show everyone
              </button>
            </div>
          )}
        </div>

        <ol className="grid gap-6 xl:grid-cols-2">
          {shown.slice(0, limit).map((p) => (
            <li key={p.post_urn} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-neutral-600 bg-neutral-800/35 p-3 transition-colors hover:border-neutral-500 sm:p-4">
              <header className="flex items-center gap-3">
                <Avatar author={{ name: p.author_name, kind: p.author_kind }} />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => pick(p.author_id)}
                    className="block max-w-full cursor-pointer truncate text-left font-main text-base tracking-normal text-neutral-50 hover:text-accent-200"
                  >
                    {p.author_name}
                  </button>
                  <p className="flex items-center gap-1.5 font-secondary text-xs text-neutral-200">
                    {p.author_kind === "company" ? "Company" : "Member"}
                    {p.posted_at ? <> · <time dateTime={new Date(p.posted_at * 1000).toISOString()}>{formatDate(p.posted_at)}</time></> : null}
                    {p.is_repost && (
                      <span className="flex items-center gap-1">
                        · <Repeat2 className="size-3" /> Repost
                      </span>
                    )}
                  </p>
                </div>
                <a
                  href={p.post_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${p.author_name}'s post on LinkedIn`}
                  className="rounded-lg p-2 text-neutral-200 transition-colors hover:bg-neutral-700/60 hover:text-neutral-50"
                >
                  <ExternalLink className="size-4" />
                </a>
              </header>
              <LinkedInEmbed post={p} />
            </li>
          ))}
        </ol>

        {shown.length === 0 && (
          <p className="rounded-2xl border border-neutral-600 px-6 py-16 text-center font-secondary text-neutral-200">
            No posts yet. Check back after the next refresh.
          </p>
        )}

        {shown.length > limit && (
          <button
            type="button"
            onClick={() => setLimit(limit + PAGE)}
            className="mx-auto cursor-pointer rounded-full border border-neutral-500 px-5 py-2 font-main text-sm text-neutral-100 transition-colors hover:border-accent-300 hover:text-accent-200"
          >
            Load {Math.min(PAGE, shown.length - limit)} more posts
          </button>
        )}
      </div>
    </div>
  );
};

export default FeedExplorer;
