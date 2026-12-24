# GitHub Flow

1. Start from the latest `main` and create a task branch such as `feat/activity-tracking` or `fix/session-expiry`.
2. Keep the branch focused on one task. Run the relevant checks using the scripts in `package.json`.
3. Push the branch and open a pull request targeting `main` when authorized. Use the pull request template and link the task if available.
4. Review the diff, resolve discussions and wait for the `validate` CI check to pass.
5. Use squash merge when authorized. GitHub deletes the merged branch automatically.

The repository protects `main` from direct pushes, force pushes and deletion. It allows self-merge after CI passes because the project has one developer.
