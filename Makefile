# Common tasks for the whole repository. Run `make` to list them.

# The backend needs JDK 25. On macOS pick it with java_home; elsewhere (CI) keep the JAVA_HOME already set.
JDK25 := $(shell /usr/libexec/java_home -v 25 2>/dev/null)
export JAVA_HOME := $(or $(JDK25),$(JAVA_HOME))

MVNW := cd backend && ./mvnw -B
NPM := cd frontend && npm

.DEFAULT_GOAL := help
.PHONY: help backend frontend test test-backend test-frontend lint format openapi client build i18n clean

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

i18n: ## Extract the source messages to frontend/src/locale/messages.json
	$(NPM) run extract-i18n

clean: ## Remove build output
	$(MVNW) clean
	rm -rf frontend/dist frontend/.angular
