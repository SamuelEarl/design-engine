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

# Runs every app and service in parallel. Backend (Gateway) on port 3000, backoffice on port 4000, Storefront on port 4100.
.PHONY: run-dev
run-dev:
	@clear
	@echo "🚀 Starting Hono and Vite development servers...\n"
	@pnpm run dev


# -------------------------
# Tests
# -------------------------

.PHONY: test-unit
test-unit:
	@clear
	@echo "🧪 Running unit tests...\n"
	@pnpm run test:unit


.PHONY: test-integration
test-integration:
	@clear
	@echo "🧪 Running integration tests...\n"
	@pnpm run test:integration


.PHONY: test-e2e
test-e2e:
	@clear
	@echo "🧪 Running end-to-end tests...\n"
	@pnpm run test:e2e


# -------------------------
# Staging
# You should run the build commands after making new changes to make sure that your applications are still compiling.
# -------------------------

.PHONY: staging-build
staging-build:
	@clear
	@echo "🛠️  Building projects for staging to make sure they still compile and work...\n"
	@pnpm run build:staging

.PHONY: prod-build
prod-build:
	@clear
	@echo "🛠️  Building projects for production to make sure they still compile and work...\n"
	@pnpm run build:prod

# -------------------------
# Local Preview
# -------------------------

.PHONY: preview-staging
preview-staging:
	@clear
	@echo "🛠️  Running local staging preview.\n"
	@pnpm run preview:staging

.PHONY: preview-prod
preview-prod:
	@clear
	@echo "🛠️  Running local production preview.\n"
	@pnpm run preview:prod


# -------------------------
# Linting and Formatting
# ESLint with the @stylistic plugin handles both linting and formatting (eslint.config.mjs), so there's no Prettier and
# no separate format targets. If your editor runs ESLint on save, you need these only to check or fix the whole repo.
# -------------------------

# Check the whole repo for linting and formatting issues. CI runs this too.
.PHONY: lint-check
lint-check:
	@clear
	@echo "🔍  Checking for linting and formatting issues...\n"
	@pnpm run lint:check

# Fix every linting and formatting issue ESLint can fix by itself.
.PHONY: lint-fix
lint-fix:
	@clear
	@echo "✏️  Fixing linting and formatting issues...\n"
	@pnpm run lint:fix


# -------------------------
# Miscellaneous
# -------------------------

.PHONY: kill
kill:
	-kill -9 $$(lsof -t -i:3000) || true

# Kill process on port
# fuser -k 3000/tcp 
