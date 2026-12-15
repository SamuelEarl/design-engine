---
"@thega/design-engine": patch
---

In a server-rendered app, the server now gets the new class list when a save adds a class. Before, the dev server kept the server's old copy of the virtual module, so the server's `css()` threw "has no rule in the generated stylesheet" for the new class and the page failed to render until the dev server restarted.

While the last dev build of `generated.css` failed, the server still takes the update, with the last good class list, so a page reload gets the same code from the server and the browser. The `virtual:design-engine` module now also exports `buildError`, the last dev build's error message or `null`, and when a class has no rule because that build failed, `css()`'s error says so and shows the build error, in place of "has no rule in the generated stylesheet".
