# Commits

Create commits only when authorized. Review the diff and include only files belonging to the task. Keep credentials and local environment files out of commits.

Use Conventional Commits with `feat`, `fix`, `refactor`, `test`, `docs` or `chore`. Keep the subject at most 72 characters and use the imperative mood, for example `feat: add daily access limits`.

Group changes into logical steps and create one commit per step. Add a body only when it explains why the change was made. Run the relevant checks before committing and report any failures.

When using the commit skill, push the task branch after all commits are created. Set the upstream with `git push -u origin HEAD` on the first push and use `git push` for subsequent pushes. Report rejected pushes without forcing them.
