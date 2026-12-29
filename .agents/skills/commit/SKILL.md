---
name: commit
description: Propose commits for approval, then commit and push for Web Access Monitor. Open a pull request only when the overall task is complete. Use when the user requests a commit or confirms that a pull request has been created.
---

# Commit

## Prepare the commit plan

1. Read `docs/rules/commit.md` and `docs/rules/github-flow.md`.
2. Inspect the current branch, status, staged and unstaged diffs, and untracked files. Identify the changes belonging to the requested task. Preserve unrelated work and keep secrets out of commits.
3. If on `main`, propose a descriptive task branch from the current state.
4. Review the selected changes and available verification results. Run `pnpm format:check` before committing. If Prettier reports issues in files belonging to the task, run `pnpm exec prettier --write` on those files, review the diff and repeat `pnpm format:check`. Report issues in unrelated files without modifying them. Follow the repository's verification guidance and distinguish user-reported results from checks run in this session.
5. Group changes into logical subtasks and propose one commit per subtask. Use Conventional Commits with `feat`, `fix`, `refactor`, `test`, `docs` or `chore`. Keep each subject at most 72 characters and use the imperative mood. Add a body only when it explains why the change was made.
6. Show the user the ordered subtasks, the files or changes included in each, each commit subject and any proposed body. Include the target branch and report the verification results. Include the PR title and description using the format below only when the overall task is complete.
7. Wait for the user's approval of this plan before creating commits, pushing or opening PRs. If the user changes the plan or the selected changes materially change, present the revised plan for approval.

## Execute after approval

1. Create the task branch if needed. Create the approved commits in order, staging only the changes for each subtask.
2. Push the task branch after all commits are created. If it has no upstream, use `git push -u origin HEAD`. Otherwise, use `git push`. Never force push. Report a rejected push and its reason.
3. If only a subtask is complete, report the commits and branch without opening a PR. Continue using the same task branch for subsequent subtasks.
4. When the overall task is complete and PR creation is approved, open one PR from the task branch using the approved title and description. If an open PR already exists for the branch, use it and update its description as needed.
5. Report the commit hashes, branch and PR link if available.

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
