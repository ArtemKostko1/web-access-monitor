---
name: commit
description: Create a focused Git commit and prepare a pull request description for Web Access Monitor. Use when the user requests a commit or confirms that the pull request has been created. On PR confirmation, follow the cleanup steps.
---

# Commit

1. Read `docs/rules/commit.md` and `docs/rules/github-flow.md`.
2. Inspect the current branch, status, staged and unstaged diffs, and untracked files. Identify the changes belonging to the requested task. Preserve unrelated work and keep secrets out of commits.
3. If on `main`, create a descriptive task branch from the current state before committing.
4. Review the selected changes and available verification results. Run `pnpm format:check` before committing. If Prettier reports issues in files belonging to the task, run `pnpm exec prettier --write` on those files, review the diff and repeat `pnpm format:check`. Report issues in unrelated files without modifying them. Follow the repository's verification guidance and distinguish user-reported results from checks run in this session.
5. Group the changes into logical steps. Create one commit per step, staging only the changes for that step.
6. Use Conventional Commits with `feat`, `fix`, `refactor`, `test`, `docs` or `chore`. Keep the subject at most 72 characters and use the imperative mood. Add a body only when it explains why the change was made.
7. After all commits are created, push the current task branch. If it has no upstream, use `git push -u origin HEAD`. Otherwise, use `git push`. Never force push. Report a rejected push and its reason.
8. Report the commit hashes and branch.
9. Prepare the PR title and description in the chat using the format below. Create a PR only when the user authorizes it.

## PR description

Use the language of the user's request unless they specify otherwise.

```markdown
## Summary

[Briefly describe the feature or bug fix and its effect.]

## Changes

- [Describe each meaningful change.]

## Verification

- [List checks and tests with their actual results.]
- [Mention checks not run or failures, if any.]
```

## After the user confirms the PR is created

1. Record the current task branch and its commit SHA. Verify that the working tree is clean.
2. Verify that the commit is available on `origin`. If the remote branch was deleted, verify that the PR head SHA matches the local commit using GitHub or the PR head reference.
3. Switch to `main` with `git switch main` and update it using `git pull --ff-only`.
4. Run `git fetch --prune origin` to remove stale remote tracking references.
5. Delete the recorded local task branch with `git branch -d <branch>`. If Git refuses because the PR was squash merged or the remote branch was deleted, use `git branch -D <branch>` only after confirming that the exact local SHA is retained by the PR. If verification fails, keep the branch and report the reason.
