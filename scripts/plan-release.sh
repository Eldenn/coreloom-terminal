#!/bin/sh
# Says what to release: the version of Coreloom Terminal, and the commit that set it. Nothing when that
# version is already out, or before the first one. Read by .github/workflows/release.yml.
set -eu
cd "$(dirname "$0")/.."
file=apps/api/package.json

version=$(node -p "require('./$file').version")
if [ "$version" = 0.0.0 ]; then
  echo "No version yet." >&2
  exit 0
fi
if answer=$(gh api "repos/{owner}/{repo}/releases/tags/v$version" 2>&1); then
  echo "v$version is already released." >&2
  exit 0
fi
# Only a clear "not found" means it is not out: publishing a version twice would change its images.
case $answer in
  *"HTTP 404"*) ;;
  *)
    echo "$answer" >&2
    exit 1
    ;;
esac
ref=$(git log -1 --format=%H -G'"version":' -- "$file")
echo "Releasing v$version from $ref." >&2
echo "version=$version"
echo "ref=$ref"
