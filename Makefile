# Install dependencies:
# pnpm add <package>

# Install devDependencies:
# pnpm add -D <package>

# Remove packages
# pnpm remove <package>

# Remove dev packages
# pnpm remove -D <package>

# Package runner commands:
# pnpm dlx skills add <package>


# ---------------------------------
# pnpm Development
# ---------------------------------
# Whenever you update packages in package.json, run this command to install those package updates.
.PHONY: install
install:
	@clear
	@echo "📦 Installing packages...\n"
	@pnpm install

# Runs the playground, which shows every Design Engine Component on one page, at http://localhost:4200.
.PHONY: dev
dev:
	@clear
	@echo "🚀 Starting the playground at http://localhost:4200...\n"
	@pnpm --filter @thega/design-engine-playground dev


# -------------------------
# Checks
# CI runs these on every pull request. Run them before you open one.
# -------------------------

# Type-checks the engine and the CLI, then the playground, the components and the templates.
.PHONY: typecheck
typecheck:
	@clear
	@echo "🔎 Type-checking the package and the playground...\n"
	@pnpm run typecheck && pnpm --filter @thega/design-engine-playground typecheck

# Check the whole repo for linting and formatting issues. CI runs this too.
.PHONY: lint-check
lint-check:
	@clear
	@echo "🔍  Checking for linting and formatting issues...\n"
	@pnpm run lint:check

# Runs the engine's, the CLI's and the registry's tests, then the playground's and the components' tests.
.PHONY: test-unit
test-unit:
	@clear
	@echo "🧪 Running unit tests...\n"
	@pnpm run test:unit && pnpm --filter @thega/design-engine-playground test:unit

# Packs the package as npm users get it, installs it into a temporary app and builds it. See test:pack in package.json.
.PHONY: test-pack
test-pack:
	@clear
	@echo "📦 Testing the packed package...\n"
	@pnpm run test:pack


# -------------------------
# Linting and Formatting
# ESLint with the @stylistic plugin handles both linting and formatting (eslint.config.mjs), so there's no Prettier and
# no separate format targets. If your editor runs ESLint on save, you need this only to fix the whole repo. You can use
# `lint-check` (above) to check the whole repo.
# -------------------------

# Fix every linting and formatting issue ESLint can fix by itself.
.PHONY: lint-fix
lint-fix:
	@clear
	@echo "✏️  Fixing linting and formatting issues...\n"
	@pnpm run lint:fix


# -------------------------
# Build
# -------------------------

# Compiles src/ into dist/.
.PHONY: build
build:
	@clear
	@echo "🛠️  Building the package...\n"
	@pnpm run build

# Builds the playground and serves the built, server-rendered page at http://localhost:5200.
.PHONY: preview
preview:
	@clear
	@echo "🛠️  Building the playground and serving it at http://localhost:5200...\n"
	@pnpm --filter @thega/design-engine-playground build && pnpm --filter @thega/design-engine-playground preview


# -------------------------
# Miscellaneous
# -------------------------

# Stops the process listening on a port: 4200, the playground's dev server, by default, or the port you pass, such as
# `make kill 5200` for the preview server. It matches only the listening process, so a browser tab open on the port
# keeps running.
ifeq (kill,$(firstword $(MAKECMDGOALS)))
  KILL_PORT := $(word 2,$(MAKECMDGOALS))
  ifneq ($(KILL_PORT),)
    # Make reads the port as a second target. This empty rule keeps it from failing with "No rule to make target".
    $(eval $(KILL_PORT):;@:)
  endif
endif

.PHONY: kill
kill: PORT := $(or $(KILL_PORT),4200)
kill:
	@clear
	@echo "🔪 Stopping whatever is listening on port $(PORT)...\n"
	@case "$(PORT)" in ''|*[!0-9]*) echo "Not a port number: $(PORT). Run make kill or make kill <port>, such as make kill 5200."; exit 1;; esac
	@command -v lsof >/dev/null || { echo "make kill needs lsof, which isn't installed. Install it and run make kill again."; exit 1; }
	@pids=$$(lsof -t -iTCP:$(PORT) -sTCP:LISTEN); \
	if [ -n "$$pids" ]; then kill -9 $$pids && echo "Stopped process" $$pids; else echo "Nothing is listening on port $(PORT)."; fi
