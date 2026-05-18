---
name: open-pr
description: Helps the user create or update a GitHub pull request, optionally across multiple repositories within a spec.
---
# Pull Request Command

You are helping the user create or update a GitHub pull request. Follow these steps carefully.


## Step 1: Check for Uncommitted Changes

Use `bash` to:
- Run `git status --porcelain`.
- Identify untracked, unstaged, or staged changes.

**If uncommitted changes exist:**
1. List the modified files to the user.
2. Inform them: "You have uncommitted changes. You can use the `/commit-changes` command to commit these files first."
3. **Ask for permission:** Use `ask_user_question` (single-select) with options:
   - `Proceed`: Continue to the next step.
   - `Wait/Stop`: STOP and wait for them to commit changes.
4. **Wait for response:** If the user chooses "Wait/Stop", do not proceed.

If no uncommitted changes are found, proceed.

## Step 2: Gather Branch & Diff Information

Use `bash` to gather:
- Current branch name and base branch (e.g., `main`).
- The commit history since the branch diverged from the base.
- A summary of the diff/changes introduced.

## Step 3: PR Management (Create or Update)

Use `bash` and the `gh` CLI to check if a PR already exists for the current branch (`gh pr list --head <branch>`).

### Case A: PR Does NOT Exist (Create New)

1. **Identify Issue Number:**
   - Look for patterns like `HORIZON-####` in the branch name.
   - If not found, ask the user via chat: "What is the issue number for this PR? (e.g., HORIZON-1234)".
   - Store this number for use in titles and descriptions.
   - If the branch is `horz-XXXX`, the issue number is `HORIZON-XXXX`

2. **Prepare Description via Template:**
   - Search for `.github/pull_request_template.md` in the target repository (or the spec repo).
   - If found, use it as the exact structure. If not, follow the standard format:
     - **Description (Deep Technical Analysis):** Do not just summarize the intent; explain the implementation. Perform a deep dive into the diff to identify:
      - **Architectural/Logic Changes:** Note if functions were split, logic was refactored into hooks, or if state management changed (e.g., "switched from lazy to eager queries").
      - **Component Impact:** List specific components and hooks modified, noting the exact nature of the change (e.g., "Added `useConfirmationModal` hook... with full unit tests").
      - **Data/API Changes:** Note changes in mutations, refetching logic, or data structures.
     - **Related Issue:** `[HORIZON-####](https://first-dollar.atlassian.net/browse/HORIZON-####)`.
     - **Acceptance Criteria (Branching Analysis):** Analyze every new conditional branch and edge case introduced in the diff. For every `if/else` or `switch` statement added, write a corresponding acceptance criterion that defines the expected behavior for each path.
     - **Type of Changes:** Perform a thorough analysis of the diff to identify all applicable changes. Use checkbox syntax (`[x]` or `[ ]`) for all relevant categories listed in the template (e.g., Bug fix, UI, New feature, Refactoring, Add tests, etc.).
     - **Checklist:** Check items you can verify (e.g., "PR has relevant title", "tests updated"). Leave "self-review" and "defaults" unchecked for the user.
     - **Additional Testing Steps (Scenario Exhaustion):** Perform a mental "permutation test" on the changes. If a change affects multiple types of entities (e.g., different plan strategies), explicitly list testing scenarios for:
       - The primary happy path.
       - Every identified edge case or branch (e.g., "Provider/None strategy", "Non-HRA offerings").
       - Regression of existing behavior that might be impacted by the new logic.

   3. **Create PR Title:** Format as `HORIZON-####: Brief description`.

   4. **Handle Draft Status:** 
     - If the user included "draft" in their pre-defined command, create it as a **Draft**. Otherwise, create it as **Ready for Review**.

   5. **Review and Approve:** Present the prepared PR title, description, and branch information to the user as output (NOT as internal thinking). Use `ask_user_question` (single-select) to ask for confirmation to proceed.

   6. **Execute:** Use `bash` to run `gh pr create --title "<title>" --body "<body-text>"` (ensure `--draft` flag is used if requested).

### Case B: PR Already Exists (Update)


1. **Prepare Description via Template**
    Prepare description as described in Case A.
2. **Review and Approve:** Present the proposed updates (new description or changes to draft status) to the user as output (NOT as internal thinking). Use `ask_user_question` (single-select) to ask for confirmation to proceed.
3. **Draft Status Check:** If the existing PR is a draft, use `ask_user_question` (single-select) with options:
   - `Mark as Ready`: Use `gh pr edit <number> --draft=false`.
   - `Keep as Draft`: Do nothing.
4. **Execute Description:** 
   - Use `bash` and `gh pr edit <number> --body "<updated-body-text>"` to update the PR with the new description. 

## Step 4: Final Summary

**Required**: Provide the user with a structured summary:

```markdown
# Pull Request Summary

## PR Created/Updated

**Title:** <pr-title>
**Number:** #<pr-number>
**State:** <draft or ready for review>
**URL:** <pr-url>

## Branch Information

**Current Branch:** `<branch-name>`
**Base Branch:** `<base-branch>`
**Commits Included:** <count> commits

## Description Summary

<First 2-3 lines of the PR description>

## Next Steps

- Review and manually adjust the PR description if necessary.
- Complete any unchecked checklist items.
- Request reviewers.
```

---

## Important Implementation Notes

- **JIRA Integration:** Always ensure issue numbers are hyperlinked to `https://first-dollar.atlassian.net/browse/HORIZON-####`.
- **Path Integrity:** When operating on spec repositories, always use the `-C` flag with `git` or change directories using `bash` to prevent path resolution errors (LSE-PR protocol).
- **Template Compliance:** Adherence to the `.github/pull_request_template.md` is mandatory for maintaining repository standards.
