# Which order should I complete the design-engine-audit and the design-engine-repo issues?

> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time.

1. Complete issues #30 to #37.
2. Move Design Engine to its own repo (issues backops-solidjs#66 and #18).
3. The error links issue(s) and the follow-up "add" issues. I think the "add" issues will be all the issues after #37.

---

## This was my original question

Which of these feature requests should I work on first?

Start with the audit, at least its research and the condition-syntax decision. Here's the order I'd use:

1. Audit research and the syntax ADR. This step changes no code, so it doesn't conflict with a later move.
2. Condition-syntax migration. If the ADR picks nested objects or & nesting, move the compound keys before anything is published. Today only the checkbox and radio button use them. After the first npm release, the same change becomes a breaking change for other people's projects.
3. Repo move. Do it once the engine's API is settled. The package you publish then has the final syntax.
4. The remaining follow-ups and the error links, in the new repo. Each feature marked "add" gets its demo in the new playground. The dynamic-value error links can point to the docs' final URL, so you write them once.

Why not the move first?
- It means publishing (#18) or setting up git-URL installs right away.
- The new playground and the docs would show a condition syntax that may change soon after.

When I'd change the order: if you need Design Engine in another project soon, do the move first. Treat the syntax decision as the first thing to finish before the first published release.
