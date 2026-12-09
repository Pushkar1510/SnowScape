# SnowScape — GitHub Setup

This machine is shared between personal and professional work. SnowScape is a
**personal** project and must only ever use the personal GitHub account.

## Configuration in place (repo-local only)

| Item | Value |
|------|-------|
| GitHub account | `Pushkar1510` (personal) |
| Repository | https://github.com/Pushkar1510/SnowScape (public) |
| Remote | `origin` → `https://github.com/Pushkar1510/SnowScape.git` |
| Commit identity | `user.name=Pushkar1510`, personal email (in `.git/config`, local only) |
| Authentication | Repo-local credential helper returning the token from `gh auth token --user Pushkar1510` |

The credential helper lives in `.git/config`. It overrides inherited helpers for
`https://github.com` and never stores a token on disk:

```ini
[credential "https://github.com"]
    helper =
    helper = "!f() { test \"$1\" = get && echo username=Pushkar1510 && echo \"password=$(gh auth token --user Pushkar1510)\"; }; f"
```

## Rules

- **Never** change global Git config (`~/.gitconfig`); it holds the work identity.
- **Never** run `gh auth switch`. The work account stays the active gh account. Use
  `GH_TOKEN=$(gh auth token --user Pushkar1510) gh …` for one-off gh commands here.
- **Never** use the existing `~/.ssh/id_ed25519` key or `git@github.com:` remotes for this
  repo. That key authenticates as the work account.
- Never commit tokens, keys or credentials.

## Verification before every push

```bash
git config --local user.email                     # personal email
git remote get-url origin                         # https://github.com/Pushkar1510/...
GH_TOKEN=$(gh auth token --user Pushkar1510) gh api user --jq .login   # Pushkar1510
```

If any check shows the work account, stop.

## Fresh clone on this machine

```bash
git clone https://github.com/Pushkar1510/SnowScape.git
cd SnowScape
git config --local user.name Pushkar1510
git config --local user.email <personal email>
git config --local credential.https://github.com.helper ''
git config --local --add credential.https://github.com.helper \
  '!f() { test "$1" = get && echo username=Pushkar1510 && echo "password=$(gh auth token --user Pushkar1510)"; }; f'
```
