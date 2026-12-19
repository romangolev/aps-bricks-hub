import { useEffect, useState } from 'react';

export interface Release {
  version: string;
  date: string;
  features: string[];
  fixes: string[];
}

export interface Changelog {
  releases: Release[];
  more: boolean;
}

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isRelease(value: unknown): value is Release {
  const r = value as Partial<Release> | null;
  return (
    typeof r?.version === 'string' &&
    typeof r.date === 'string' &&
    /^(\d{4}-\d{2}-\d{2})?$/.test(r.date) &&
    strings(r.features) &&
    strings(r.fixes)
  );
}

export function parseChangelog(value: unknown): Changelog | null {
  const c = value as Partial<Changelog> | null;
  if (!Array.isArray(c?.releases) || c.releases.length === 0) return null;
  const releases = c.releases.filter(isRelease);
  return releases.length > 0 ? { releases, more: c.more === true } : null;
}

export async function fetchChangelog(
  url = `${import.meta.env.BASE_URL}changelog.json`,
): Promise<Changelog | null> {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) return null;
    return parseChangelog(await response.json());
  } catch {
    return null;
  }
}

let pending: Promise<Changelog | null> | null = null;

export function loadChangelog(): Promise<Changelog | null> {
  pending ??= fetchChangelog();
  return pending;
}

export function useChangelog(): Changelog | null {
  const [changelog, setChangelog] = useState<Changelog | null>(null);
  useEffect(() => {
    let live = true;
    void loadChangelog().then((value) => {
      if (live) setChangelog(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return changelog;
}
