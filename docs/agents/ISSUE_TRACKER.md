# Issue tracker: GitHub

Issues and PRDs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue.** `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue.** `gh issue view <number> --comments`, filtering comments by `jq` and fetching labels.
- **List issues.** `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue.** `gh issue comment <number> --body "..."`
- **Apply / remove labels.** `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close.** `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`. The `gh` CLI does this automatically when run inside a clone.

## When a skill says "publish to the issue tracker"

Create a GitHub issue, then add it to the project board straight away:

```sh
gh project item-add 14 --owner SamuelEarl --url <issue-url> --format json --jq '.id'
```

Always run this, whether or not the board's auto-add workflow is on. It adds the issue if it isn't on the board yet, and prints its item ID either way. The item ID is what you need to set the issue's Status column.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.

## Project board

Project: Design Engine (#14)
URL: https://github.com/users/SamuelEarl/projects/14
Owner: SamuelEarl (a user, not an org: use `user(login: "SamuelEarl")` in GraphQL)
Project node ID: `PVT_kwHOAQVmTc4BvHr2`
Status field ID: `PVTSSF_lAHOAQVmTc4BvHr2zhtJGyc`

## Label to column mapping

To move an issue to a column, apply the label, then update the project item's Status field using the option ID below. The project node ID and Status field ID are given above. Find the issue's project item ID, then set its Status:

```sh
gh api graphql -f query='mutation { updateProjectV2ItemFieldValue(input: {
  projectId: "PVT_kwHOAQVmTc4BvHr2"
  itemId: "<item-id>"
  fieldId: "PVTSSF_lAHOAQVmTc4BvHr2zhtJGyc"
  value: { singleSelectOptionId: "<option-id>" }
}) { projectV2Item { id } } }'
```

| Status label                  | Column      | Status option ID |
| ----------------------------- | ----------- | ---------------- |
| status:needs-triage           | Backlog     | a1c25a2c         |
| status:needs-info             | Backlog     | a1c25a2c         |
| status:ready-to-create-issues | Ready       | e924a1bb         |
| status:ready-for-agent        | Ready       | e924a1bb         |
| status:ready-for-human        | Ready       | e924a1bb         |
| status:in-progress            | In progress | 8e5808a8         |
| status:in-review              | In review   | 8f88f93c         |
| status:no-action              | Done        | 3a10340b         |
| status:complete               | Done        | 3a10340b         |
