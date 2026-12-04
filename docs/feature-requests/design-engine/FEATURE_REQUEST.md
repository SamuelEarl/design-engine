> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time.

I have started creating a Design Engine that is found in the apps/admin/src/design-engine directory. It is similar to Panda CSS and StyleX. I started using Panda CSS, but I didn't like the API very much. So I decided to make my own Design Engine.

You can read the README.md file in the design-engine directory for more details about the project and the TODOS.md file in the design-engine directory has more feature requests/enhancements.

These are some extra feature request/enhancements that I want to work on:

* I need to figure out how to define and use fonts with this system.
* TypeScript property keys need to convert to their CSS equivalents. How do I ensure that the generated property keys are legitimate and accurate CSS property keys? And TypeScript property values also need to convert to their CSS equivalents. How do I ensure that the generated property values are legitimate and accurate CSS property values?
    * I either need to create a linter that can handle this or maybe Panda CSS already has one that will work for this project that I can copy and tweak.
    * The linter should also check for proper key and value names as well as other selectors (e.g. "& [id]", "h1, h2, h3, h4, h5, h6").
    * I want TypeScript (or a linter) to throw an error if a reference to a value (e.g. `theme.colors`) returns an object instead of a string.
    * How can I type the style objects that are passed to css() to ensure that a string is being referenced in the values instead of another data type? 
* I want to use separate light and dark color objects in the theme.ts file. I need to research how to create light and dark themes while also maintaining brand colors and guidelines.
