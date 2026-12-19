/**
 * Claude Code stores each project under a folder named after its path with
 * every non-alphanumeric character replaced by `-`, e.g. `/home/alice/repo/my-app` →
 * `-home-alice-repo-my-app`. Dashes in real folder names make this lossy, so
 * the path cannot be decoded. Instead, strip the dash-separated prefix that all
 * projects share and show what is left; aliases override the result.
 */

const HOME_PREFIX = /^-(?:home|Users)-[^-]+-/;

/**
 * Claude Code's folder key for a path: every character other than an ASCII
 * letter or digit becomes `-` (`/home/a/my_app` → `-home-a-my-app`). Other
 * agents' paths are keyed the same way, so one folder is one project.
 */
export function folderKey(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, "-");
}

function tokens(raw: string): string[] {
  return raw.split("-");
}

/** Longest run of leading tokens that every key shares. */
function commonPrefixLength(keys: string[][]): number {
  if (keys.length < 2) return 0;
  const shortest = Math.min(...keys.map((k) => k.length));
  let n = 0;
  while (n < shortest && keys.every((k) => k[n] === keys[0][n])) n++;
  return n;
}

export function buildProjectNames(
  raws: string[],
  aliases: Map<string, string>,
): Map<string, string> {
  const split = raws.map(tokens);
  const prefix = commonPrefixLength(split);
  const names = new Map<string, string>();

  raws.forEach((raw, i) => {
    const alias = aliases.get(raw);
    if (alias) {
      names.set(raw, alias);
      return;
    }

    let name: string;
    if (prefix > 0) {
      // Always keep at least the last token, even when one project's path
      // is itself the shared prefix (e.g. a session started in $HOME).
      const keep = Math.min(prefix, split[i].length - 1);
      name = split[i].slice(keep).join("-");
    } else {
      name = raw.replace(HOME_PREFIX, "");
    }

    names.set(raw, name.replace(/^-+/, "") || raw);
  });

  return names;
}
