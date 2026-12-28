# Common tasks for the whole repository. Run `make` to list them.

# The backend needs JDK 25. On macOS pick it with java_home; elsewhere (CI) keep the JAVA_HOME already set.
JDK25 := $(shell /usr/libexec/java_home -v 25 2>/dev/null)
export JAVA_HOME := $(or $(JDK25),$(JAVA_HOME))

MVNW := cd backend && ./mvnw -B
NPM := cd frontend && npm

.DEFAULT_GOAL := help
.PHONY: kilometre-posts help backend frontend test test-backend test-frontend lint format openapi client build i18n clean \
	up down logs observability router e2e e2e-up e2e-test e2e-down e2e-safari

# The end-to-end stack: compose.yaml with WireMock in place of the real feeds, under its own project name.
# Its passwords are generated once into a git-ignored file, which the tests read too.
E2E_SECRETS := e2e/.secrets.env
# Euskalmet's API asks for a token signed with a private key: one made for the stack, which WireMock
# does not check. Readable by all, since the backend's user in the container has to read it.
E2E_KEY := e2e/.euskalmet-key.pem
E2E := docker compose -p bidean-e2e --env-file e2e/e2e.env --env-file $(E2E_SECRETS) -f compose.yaml -f compose.e2e.yaml
# The browsers the end-to-end tests run in, by their names in e2e/playwright.config.ts: Chromium as a
# computer and as a phone, which is what GitHub runs. `make e2e-safari` asks for WebKit's two.
E2E_PROJECTS ?= desktop mobile

help: ## List the available tasks
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "} {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

backend: ## Run the API on :8081 (starts the PostGIS container from backend/compose.yaml)
	$(MVNW) spring-boot:run

frontend: ## Run the web app on :4200, proxying /api to the backend (Spanish; `npm start -- --configuration=eu` for Basque)
	$(NPM) start

test: test-backend test-frontend ## Run every test suite

test-backend: ## Unit and integration tests (Testcontainers needs Docker running)
	$(MVNW) verify

test-frontend: ## Unit tests with Vitest
	$(NPM) test -- --watch=false

lint: ## Lint the frontend
	$(NPM) run lint

format: ## Format the backend (palantir-java-format) and the frontend (Prettier)
	$(MVNW) -q spotless:apply
	$(NPM) run format

openapi: ## Regenerate api/openapi.json from the running API's description
	$(MVNW) -q test -Dtest=OpenApiContractTests -Dopenapi.update=true

client: ## Regenerate the frontend's API client from api/openapi.json
	$(NPM) run generate:api

build: ## Build the backend jar and the localized SSR frontend
	$(MVNW) -DskipTests package
	$(NPM) run build

kilometre-posts: ## Rebuild the IGN kilometre posts from the CNIG's RT_*_gpkg.zip files in DIR (default ~/Downloads)
	python3 -I scripts/kilometre-posts.py $(or $(DIR),$(HOME)/Downloads) backend/src/main/resources/kilometres/ign-kilometre-posts.csv

i18n: ## Extract the source messages to frontend/src/locale/messages.json
	$(NPM) run extract-i18n

up: ## Build and start the whole stack on https://localhost (needs .env, see .env.example)
	docker compose up --build --detach --wait

down: ## Stop the stack (the database volume stays)
	docker compose --profile observability down

logs: ## Follow the stack's logs
	docker compose logs --follow

observability: ## Start the stack with Prometheus and Grafana (http://localhost:3000)
	docker compose --profile observability up --build --detach --wait

router: ## Build the routing engine's image with the Basque Country's own map (a 70 MB download) and check its answers
	docker build --build-arg EXTRACT=pais-vasco --tag bidean/bidean-router:local router
	sh router/check.sh bidean/bidean-router:local

e2e: ## Run the end-to-end tests against a fresh stack, then remove it
	$(MAKE) e2e-up
	$(MAKE) e2e-test || { $(MAKE) e2e-down; exit 1; }
	$(MAKE) e2e-down

$(E2E_SECRETS):
	@umask 077 && printf 'POSTGRES_PASSWORD=%s\nBIDEAN_ADMIN_PASSWORD=%s\n' \
		"$$(openssl rand -hex 16)" "$$(openssl rand -hex 16)" > $@

$(E2E_KEY):
	@openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out $@ 2>/dev/null && chmod 644 $@

e2e-up: $(E2E_SECRETS) $(E2E_KEY) ## Start the end-to-end stack (https://localhost:8443, WireMock admin on :8089)
	$(E2E) up --build --detach --wait

e2e-test: $(E2E_SECRETS) ## Run Playwright against a running end-to-end stack (PW_CHANNEL=chrome uses your Chrome)
	cd e2e && npm ci --no-audit --no-fund && set -a && . ./.secrets.env && set +a && npx playwright test $(E2E_PROJECTS:%=--project=%)

e2e-safari: ## The same tests in WebKit, Safari's engine, as a Mac and as an iPhone (on a Mac: fresh stack, then removed)
	cd e2e && npm ci --no-audit --no-fund && npx playwright install webkit
	$(MAKE) e2e E2E_PROJECTS='safari iphone'

e2e-down: $(E2E_SECRETS) ## Stop the end-to-end stack and delete its data
	$(E2E) down --volumes

clean: ## Remove build output
	$(MVNW) clean
	rm -rf frontend/dist frontend/.angular
